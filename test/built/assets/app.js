// The made-up app for test/built/index.html. It draws a different page for each address, and says whether it could reach the internet.
const pages = {
  '/': `<h1>Home</h1>
    <nav aria-label="Sections"><a href="#plans">Plans</a> <a href="#help">Help</a></nav>
    <section id="plans"><h2>Plans</h2><p>Pick a plan.</p></section>
    <section id="help"><h2>Help</h2><p>Ask us anything.</p></section>`,
  // The "Billing" tab opens a section headed "Payments": a label-parity problem, on purpose.
  '/settings': `<h1>Settings</h1>
    <nav class="tabs" aria-label="Settings sections"><a href="#payments">Billing</a> <a href="#security">Security</a></nav>
    <section id="payments"><h2>Payments</h2><p>Cards and invoices.</p></section>
    <section id="security"><h2>Security</h2><p>Password and sessions.</p></section>`,
}
const root = document.getElementById('root')
root.innerHTML = pages[location.pathname] ?? '<h1>Not found</h1>'
const net = document.createElement('p')
net.id = 'net'
net.textContent = 'net:asking'
root.append(net)
fetch('https://example.com/', { mode: 'no-cors' })
  .then(() => (net.textContent = 'net:online'))
  .catch(() => (net.textContent = 'net:offline'))
