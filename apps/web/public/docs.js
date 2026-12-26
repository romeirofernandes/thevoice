document.addEventListener("click", async event => {
  const button = event.target.closest?.(".copy");
  if (!button) return;
  try { await navigator.clipboard.writeText(button.parentElement.querySelector("code").textContent); button.textContent = "Copied"; } catch { button.textContent = "Select it instead"; }
  setTimeout(() => { button.textContent = "Copy"; }, 1800);
});
// Marks the part you're reading.
const links = new Map([...document.querySelectorAll(".contents a")].map(link => [link.hash.slice(1), link]));
const heads = [...document.querySelectorAll("main h2")];
const mark = () => { const now = heads.filter(head => head.getBoundingClientRect().top < 160).at(-1) ?? heads[0]; for (const [id, link] of links) { if (id === now.id) link.setAttribute("aria-current", "true"); else link.removeAttribute("aria-current"); } };
addEventListener("scroll", mark, { passive: true });
mark();
