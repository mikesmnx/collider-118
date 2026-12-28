import { readFileSync, writeFileSync } from 'node:fs'
// Normalize before encoding so the embedded favicon is identical across checkouts.
const read = (name) => readFileSync('dist/' + name, 'utf8').replaceAll('\r\n', '\n')
const html = read('index.html')
  .replace('<head>', '<head><!--' + read('three-LICENSE.txt') + '-->')
  .replace(
    /<script type="module"[^>]*src="\/([^"]+)"><\/script>/,
    (_, path) => '<script type="module">' + read(path).replaceAll('</script', '<\\/script') + '</script>',
  )
  .replace(/<link rel="stylesheet"[^>]*href="\/([^"]+)">/, (_, path) => '<style>' + read(path) + '</style>')
  .replace('/favicon.svg', 'data:image/svg+xml;base64,' + Buffer.from(read('favicon.svg')).toString('base64'))
  .replace(/\s*<meta property="og:image[^>]*>/g, '')
if (html.includes('src="/assets/')) throw Error('Missing inline bundle')
writeFileSync('Collider-118.html', html)
