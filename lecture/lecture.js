(() => {
  "use strict";
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  // Les pages ouvertes depuis le disque visent le port habituel de l’application.
  if (location.protocol !== "file:") document.querySelector(".journal").href = "/";
  const bar = document.querySelector(".tools");
  const modeCode = () => root.classList.contains("notebook");
  const inputs = [...document.querySelectorAll(".input")];
  const anchors = [...document.querySelectorAll(
    "main :is(h1,h2,h3,p,li,blockquote,img,.scroll,.output pre,#plan)"
  )];
  const announce = text => { byId("etat").textContent = text; };
  const top = () => bar.offsetHeight + 14;
  let previous = null;

  // Sur téléphone, garder le libellé et montrer des colonnes entières.
  // Sans JavaScript, la zone reste accessible par défilement horizontal.
  function preparerTableau(zone) {
    const table = zone.querySelector("table");
    const rows = [...table.rows];
    const cols = [...rows[0].cells];
    const controls = byId("navigation-colonnes").content.firstElementChild.cloneNode(true);
    const [prev, next] = controls.querySelectorAll("button");
    const status = controls.querySelector("span");
    zone.before(controls);
    let groups = [], index = 0, width = 0;

    function afficher(groupe) {
      if (!groups[groupe]) return;
      index = groupe;
      const [start, end] = groups[index];
      for (const row of rows) {
        for (const cell of row.cells) {
          const i = cell.cellIndex;
          cell.hidden = i > 0 && (i < start || i > end);
        }
      }
      prev.disabled = index === 0;
      next.disabled = index === groups.length - 1;
      const interval = start === end ? String(start) : start + " à " + end;
      status.textContent = (start === end ? "Colonne " : "Colonnes ") + interval + " sur " + (cols.length - 1);
      zone.tabIndex = zone.scrollWidth > zone.clientWidth + 1 ? 0 : -1;
    }

    function ajuster(force = false) {
      if (width === zone.clientWidth && !force) return;
      width = zone.clientWidth;
      const current = groups[index]?.[0] || 1;
      for (const cell of table.querySelectorAll("[hidden]")) cell.hidden = false;
      groups = [];
      controls.hidden = true;
      zone.tabIndex = -1;
      if (zone.scrollWidth <= width + 1) return;
      const sizes = cols.map(col => col.getBoundingClientRect().width);
      let start = 1, total = sizes[0];
      for (let i = 1; i < sizes.length; i++) {
        if (total + sizes[i] > width && i > start) {
          groups.push([start, i-1]);
          start = i;
          total = sizes[0];
        }
        total += sizes[i];
      }
      groups.push([start, cols.length-1]);
      controls.hidden = groups.length < 2;
      afficher(groups.findIndex(([a,b]) => a <= current && current <= b));
    }

    prev.onclick = () => afficher(index - 1);
    next.onclick = () => afficher(index + 1);
    let touch;
    zone.addEventListener("touchstart", e => {
      touch = e.touches.length === 1 ? e.touches[0] : null;
    }, {passive:true});
    zone.addEventListener("touchend", e => {
      if (!touch || e.touches.length || zone.scrollWidth > zone.clientWidth + 1) return;
      const dx = touch.clientX - e.changedTouches[0].clientX;
      const dy = touch.clientY - e.changedTouches[0].clientY;
      if (Math.abs(dx) > Math.max(50, Math.abs(dy)*2)) afficher(index + Math.sign(dx));
    }, {passive:true});
    ajuster();
    window.addEventListener("resize", () => ajuster());
    document.fonts.ready.then(() => ajuster(true));
  }
  document.querySelectorAll(".nn-tableau:not(.nn-guide) .nn-zone").forEach(preparerTableau);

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

  // Réutiliser la figure du notebook sans ajouter une deuxième copie au fichier HTML.
  const viewer = byId("visionneuse");
  const detail = viewer.querySelector(".detail");
  function showFigure(image) {
    const copy = image.cloneNode();
    copy.removeAttribute("id");
    detail.replaceChildren(copy);
    detail.classList.remove("fit");
    byId("titre-figure").textContent = "Figure " + image.id.split("-")[1];
    byId("ajuster").textContent = "Ajuster";
    viewer.showModal();
    detail.scrollTo(0, 0);
    byId("ajuster").hidden = detail.scrollWidth <= detail.clientWidth && detail.scrollHeight <= detail.clientHeight;
  }
  byId("ajuster").onclick = event => {
    event.currentTarget.textContent = detail.classList.toggle("fit") ? "Agrandir" : "Ajuster";
    detail.scrollTo(0, 0);
  };
  byId("fermer").onclick = () => viewer.close();
  viewer.onclose = () => detail.replaceChildren();
  viewer.onclick = event => { if (event.target === viewer) viewer.close(); };

  byId("etude").addEventListener("click", event => {
    if (event.target.matches(".output img")) return showFigure(event.target);
    const button = event.target.closest("button");
    if (!button) return;
    if (button.matches(".zoom")) showFigure(button.previousElementSibling);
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
