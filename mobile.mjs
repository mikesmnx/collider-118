import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { BlockList } from 'node:net'
import { networkInterfaces } from 'node:os'

// Expose only the built game on one private interface, never the Vite dev server.
const privateIPs = new BlockList()
privateIPs.addSubnet('10.0.0.0', 8)
privateIPs.addSubnet('172.16.0.0', 12)
privateIPs.addSubnet('192.168.0.0', 16)
const candidates = Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
  addresses.filter(ip => !ip.internal && ip.family === 'IPv4' && privateIPs.check(ip.address))
    .map(ip => ({ ...ip, name })),
)
const selected = process.argv[2]
  ? candidates.find(ip => ip.address === process.argv[2])
  : candidates.find(ip => /^(wi-fi|wifi|wlan0)$/i.test(ip.name)) ??
    (candidates.length === 1 ? candidates[0] : undefined)
if (!selected) {
  console.error('Choose your private LAN address with npm run mobile -- <IPv4>')
  for (const ip of candidates) console.error(ip.name, ip.address)
  process.exit(1)
}

const port = 5119
const host = selected.address + ':' + port
const lan = new BlockList()
lan.addSubnet(selected.address, Number(selected.cidr.split('/')[1]))
const game = new URL('./Collider-118.html', import.meta.url)
createServer(async (req, res) => {
  if (req.headers.host !== host || !lan.check(req.socket.remoteAddress)) {
    return res.writeHead(403).end()
  }
  if (!['GET', 'HEAD'].includes(req.method) || req.url.split('?')[0] !== '/') {
    return res.writeHead(404).end()
  }
  try {
    const html = await readFile(game)
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': html.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : html)
  } catch {
    res.writeHead(503).end()
  }
}).listen(port, selected.address, () => {
  console.log('Collider 118 on ' + selected.name + ' · http://' + host + '/')
})
