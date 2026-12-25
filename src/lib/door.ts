// The way to the editor: the dot over the "i" in the name at the bottom of the page. Without the key it only leads to the sign-in
export function door() {
  const line = document.querySelector<HTMLElement>('.fine'), text = line?.firstChild;
  if (!line || !text || window.parent !== window) return;
  line.addEventListener('click', (e) => {
    const at = text.textContent!.indexOf('Daniel') + 3, letter = document.createRange();
    letter.setStart(text, at); letter.setEnd(text, at + 1);
    const box = letter.getBoundingClientRect();
    if (Math.abs(e.clientX - box.x - box.width / 2) < 18 && Math.abs(e.clientY - box.y - 4) < 22) location.href = `/edytor/?${new URLSearchParams({ from: location.pathname })}`;
  });
}
