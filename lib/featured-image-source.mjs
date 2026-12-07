import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import {isIP} from 'node:net';
import ipaddr from 'ipaddr.js';

const maxBytes = 32 * 1024 * 1024;
export async function sourceBytes(input) {
  let url = new URL(input, 'https://mshraq.com');
  const signal = AbortSignal.timeout(20000);
  for (let hop = 0; hop < 5; hop++) {
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        isIP(url.hostname) || url.hostname.includes(':') || (url.hostname==='mshraq.com' && url.pathname.startsWith('/images/')))
      throw Error('Unsupported image URL');
    const addresses = await lookup(url.hostname,{all:true,family:4});
    if (!addresses.length || addresses.some(a=>ipaddr.parse(a.address).range()!=='unicast'))
      throw Error('Invalid source address');
    // Pin the connection to the checked address; validate TLS against the original host.
    const address = addresses[0].address;
    const response = await new Promise((resolve,reject) => {
      const req = request(url,{agent:false,family:4,signal,headers:{Accept:'image/*'},
        lookup:(_host,options,cb)=>options.all ? cb(null,[{address,family:4}]) : cb(null,address,4)},resolve);
      req.on('error',reject);
      req.end();
    });
    if ([301,302,303,307,308].includes(response.statusCode) && response.headers.location) {
      response.destroy();
      url = new URL(response.headers.location,url);
      continue;
    }
    if (response.statusCode!==200 || Number(response.headers['content-length'])>maxBytes) {
      response.destroy();
      throw Error('Source HTTP '+response.statusCode);
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of response) {
      size += chunk.length;
      if (size>maxBytes) { response.destroy(); throw Error('Oversized source'); }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks,size);
  }
  throw Error('Too many source redirects');
}
