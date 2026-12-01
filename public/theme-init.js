// Aplica o tema escolhido nas Definições antes de a app arrancar, para não
// "piscar" de claro para escuro. Ficheiro à parte (não inline) por causa da
// CSP `script-src 'self'` em vercel.json. A mesma chave de lib/appSettings.js.
try {
  var theme = localStorage.getItem('stingy.theme')
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme)
    var metas = document.querySelectorAll('meta[name="theme-color"]')
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', theme === 'dark' ? '#000000' : '#f2f2f7')
  }
} catch (e) {
  // sem localStorage: segue o sistema
}
