(() => {
  "use strict";
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const bar = document.querySelector(".tools");
  const modeCode = () => root.classList.contains("notebook");
  const inputs = [...document.querySelectorAll(".input")];
  const anchors = [...document.querySelectorAll(
    "main :is(h1,h2,h3,p,li,blockquote,img,.scroll,.output pre,#plan)"
  )];
  const announce = text => { byId("etat").textContent = text; };
  const top = () => bar.offsetHeight + 14;
  let previous = null;

  function setMode(notebook) {
    root.classList.toggle("notebook", notebook);
    byId("lecture").setAttribute("aria-pressed", String(!notebook));
    byId("notebook").setAttribute("aria-pressed", String(notebook));
    // Les fichiers locaux ne partagent pas nécessairement le même stockage.
    for (const link of document.querySelectorAll("[data-study]")) {
      link.hash = notebook ? "notebook" : "";
    }
  }

  function remember(hash) {
    // Une ancre suffit, y compris si la page est ouverte directement depuis le disque.
    try {
      history.replaceState(null, "", location.href.split("#")[0] + hash);
    } catch { /* La lecture reste possible dans une prévisualisation restreinte. */ }
  }

  function expand(input, open) {
    input.querySelector(".fold").setAttribute("aria-expanded", String(open));
    input.querySelector("pre").hidden = !open;
  }

  function jump(input, focus = false) {
    expand(input, true);
    input.querySelector("pre").scrollTop = 0;
    input.scrollIntoView({block:"start"});
    if (focus) input.querySelector(".fold").focus({preventScroll:true});
  }

  function switchView(notebook, target) {
    if (notebook === modeCode() && !target) return;
    const start = scrollY;
    const line = top();
    const marker = anchors.find(a => a.getBoundingClientRect().bottom > line);
    const offset = marker ? marker.getBoundingClientRect().top - line : 0;
    // Si l’utilisateur revient immédiatement, retrouver exactement son point de départ.
    const back = !notebook && previous && Math.abs(start - previous.code) < 3;
    const intro = byId("plan").getBoundingClientRect().top >= line;
    // Si le résultat est déjà à l’écran, montrer la cellule qui l’a calculé.
    const result = marker?.closest(".output");
    const near = notebook && result && result.getBoundingClientRect().top < innerHeight / 2
      ? result.previousElementSibling : null;
    const active = !notebook && inputs.find(el => {
      const box = el.getBoundingClientRect();
      return box.top <= line + 40 && box.bottom > line;
    });

    setMode(notebook);
    remember(target ? "#" + target.id : notebook ? "#notebook" : "");
    if (back) {
      window.scrollTo(0, previous.reading);
    } else if (target || near || (notebook && intro)) {
      jump(target || near || inputs[0], Boolean(target));
    } else if (active) {
      const output = active.parentElement.querySelector(".output");
      const next = output || marker;
      if (next) next.scrollIntoView({block:"start"});
    } else if (marker && start > 0) {
      window.scrollBy(0, marker.getBoundingClientRect().top - offset - top());
    }
    previous = notebook ? {reading:start, code:scrollY} : null;
    announce(notebook ? "Vue Notebook, code Python et résultats." : "Vue Lecture, résultats sans le code.");
  }

  byId("lecture").onclick = () => switchView(false);
  byId("notebook").onclick = () => switchView(true);
  byId("cellules").onchange = event => {
    const number = event.target.value;
    if (number === "") return;
    previous = null;
    if (number === "0") {
      remember("#notebook");
      window.scrollTo(0, 0);
    } else {
      const input = byId("code-" + number);
      remember("#" + input.id);
      jump(input, true);
    }
    event.target.value = "";
  };

  async function copy(button) {
    const code = button.closest(".input").querySelector("code");
    let copied = false;
    try {
      await navigator.clipboard.writeText(code.textContent);
      copied = true;
    } catch {
      // Certains navigateurs refusent l’API presse-papiers pour les fichiers locaux.
      expand(button.closest(".input"), true);
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      try { copied = document.execCommand("copy"); } catch { /* Conserver la sélection. */ }
      if (copied) selection.removeAllRanges();
    }
    const label = copied ? "Copié" : "Code sélectionné";
    button.querySelector("span").textContent = label;
    button.querySelector("use").setAttribute("href", copied ? "#i-check" : "#i-copy");
    announce(copied ? "Code copié dans le presse-papiers." : "Code sélectionné. Utilisez la commande Copier.");
    clearTimeout(button.timer);
    button.timer = setTimeout(() => {
      button.querySelector("span").textContent = "Copier";
      button.querySelector("use").setAttribute("href", "#i-copy");
    }, 1900);
  }

  byId("etude").addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.matches(".show-code")) switchView(true, byId("code-" + button.dataset.target));
    if (button.matches(".fold")) expand(button.closest(".input"), button.getAttribute("aria-expanded") !== "true");
    if (button.matches(".copy")) copy(button);
  });

  function applyHash() {
    const hash = location.hash.slice(1);
    const input = /^code-\d+$/.test(hash) && byId(hash);
    if (input || hash === "notebook") setMode(true);
    if (input) jump(input);
  }
  window.addEventListener("hashchange", applyHash);
  applyHash();
})();
