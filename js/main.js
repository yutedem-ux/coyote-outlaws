(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const fetchJSON = (path) =>
    fetch(path, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "text") node.textContent = v;
      else node.setAttribute(k, v);
    }
    (children || []).forEach((c) => c && node.appendChild(c));
    return node;
  }

  const safeUrl = (u) => {
    if (!u || !String(u).trim()) return "";
    try {
      const url = new URL(u, location.href);
      return ["https:", "http:", "mailto:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  };

  // Navigation
  const nav = $("nav");
  const toggle = $("navToggle");
  const links = $("navLinks");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  links.addEventListener("click", (e) => {
    if (e.target.tagName === "A") { links.classList.remove("open"); toggle.setAttribute("aria-expanded", "false"); }
  });
  $("year").textContent = new Date().getFullYear();

  function showSection(name, show) {
    $(name).hidden = !show;
    document.querySelectorAll(`[data-section-link="${name}"]`).forEach((a) => (a.hidden = !show));
  }
  showSection("listen", false);
  showSection("photos", false);

  // Turn a Spotify / YouTube / SoundCloud / Bandcamp link into an embed
  function buildEmbed(raw) {
    const href = safeUrl((raw || "").trim());
    if (!href) return null;
    const url = new URL(href);
    const host = url.hostname.replace(/^www\./, "");

    if (host === "open.spotify.com") {
      const path = url.pathname.replace(/^\/intl-[a-z]+/, "").replace(/^\/embed/, "");
      const type = path.split("/")[1];
      const height = type === "track" ? 152 : 380;
      return el("iframe", { src: `https://open.spotify.com/embed${path}?theme=0`, height, loading: "lazy",
        allow: "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture", title: "Spotify player" });
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be") {
      let id = url.searchParams.get("v");
      if (host === "youtu.be") id = url.pathname.slice(1);
      if (!id) { const m = url.pathname.match(/\/(?:shorts|embed|live)\/([\w-]+)/); id = m && m[1]; }
      const list = url.searchParams.get("list");
      const src = id ? `https://www.youtube-nocookie.com/embed/${id}` :
        list ? `https://www.youtube-nocookie.com/embed/videoseries?list=${list}` : "";
      if (!src) return null;
      return el("iframe", { src, class: "video", loading: "lazy", allowfullscreen: "",
        allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture", title: "YouTube video" });
    }
    if (host === "soundcloud.com") {
      return el("iframe", { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(href)}&color=%232f7bff&visual=true`,
        height: 360, loading: "lazy", title: "SoundCloud player" });
    }
    if (host === "bandcamp.com" && url.pathname.startsWith("/EmbeddedPlayer")) {
      return el("iframe", { src: href, height: 470, loading: "lazy", title: "Bandcamp player" });
    }
    return null;
  }

  function renderSite(site) {
    if (!site) return;
    if (site.band_name) {
      document.querySelectorAll("[data-band-name]").forEach((n) => (n.textContent = site.band_name));
      document.title = site.band_name;
    }
    if (site.tagline) document.querySelectorAll("[data-tagline]").forEach((n) => (n.textContent = site.tagline));
    if (site.tagline_secondary) document.querySelectorAll("[data-tagline-secondary]").forEach((n) => (n.textContent = site.tagline_secondary));

    const about = $("aboutText");
    about.replaceChildren(...String(site.about || "").split(/\n\s*\n/).filter(Boolean).map((p) => el("p", { text: p.trim() })));

    const members = (site.members || []).filter((m) => m && m.name);
    $("members").replaceChildren(...members.map((m) =>
      el("li", {}, [el("span", { text: m.name }), m.role ? el("span", { class: "role", text: m.role }) : null])));

    const embed = buildEmbed(site.featured_media);
    if (embed) { $("embed").replaceChildren(embed); showSection("listen", true); }

    const setMail = (a, addr) => { a.href = "mailto:" + addr; a.textContent = addr; };
    if (site.contact_email) setMail($("contactEmail"), site.contact_email);
    if (site.booking_email) { setMail($("bookingEmail"), site.booking_email); $("bookingWrap").hidden = false; }

    const labels = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube", spotify: "Spotify", bandcamp: "Bandcamp" };
    const socials = Object.entries(site.socials || {})
      .map(([k, v]) => [labels[k] || k, safeUrl(v)])
      .filter(([, v]) => v)
      .map(([label, href]) => el("li", {}, [el("a", { class: "btn btn-ghost btn-small", href, target: "_blank", rel: "noopener", text: label })]));
    $("socials").replaceChildren(...socials);
  }

  function renderGigs(data) {
    const list = $("gigList");
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    const gigs = ((data && data.gigs) || [])
      .map((g) => ({ ...g, d: new Date(g.date) }))
      .filter((g) => !isNaN(g.d) && g.d >= startOfToday)
      .sort((a, b) => a.d - b.d);

    renderNextGig(gigs[0]);
    if (!gigs.length) {
      list.replaceChildren(el("li", { class: "gig-empty", text: "No dates announced right now. Follow us to hear first." }));
      return;
    }
    const month = new Intl.DateTimeFormat("en-GB", { month: "short" });
    const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

    list.replaceChildren(...gigs.map((g) => {
      const meta = [g.city, `${weekday.format(g.d)} ${time.format(g.d)}`, g.note].filter(Boolean).join(" · ");
      const ticket = safeUrl(g.ticket_url || "");
      let action;
      if (g.sold_out) action = el("span", { class: "btn btn-small btn-disabled", text: "Sold out" });
      else if (ticket) action = el("a", { class: "btn btn-small btn-neon", href: ticket, target: "_blank", rel: "noopener", text: g.button_text || "Tickets" });
      else action = el("span", { class: "btn btn-small btn-disabled", text: "On the door" });

      return el("li", { class: "gig" }, [
        el("div", { class: "gig-date" }, [
          el("span", { class: "gig-day", text: String(g.d.getDate()) }),
          el("span", { class: "gig-month", text: month.format(g.d) }),
        ]),
        el("div", {}, [el("div", { class: "gig-venue", text: g.venue || "TBC" }), el("div", { class: "gig-meta", text: meta })]),
        el("div", { class: "gig-action" }, [action]),
      ]);
    }));
  }

  function renderNextGig(g) {
    const box = $("nextGig");
    if (!g) { box.hidden = true; return; }
    const date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(g.d);
    const time = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).format(g.d).replace(" ", "");
    $("nextGigWhen").textContent = `${date} · ${time}`;
    $("nextGigWhere").textContent = [g.venue, g.city].filter(Boolean).join(", ");
    box.hidden = false;
  }

  function renderGallery(data) {
    const photos = ((data && data.photos) || []).filter((p) => p && p.image);
    if (!photos.length) return;
    const lb = $("lightbox"), lbImg = $("lightboxImg");
    $("gallery").replaceChildren(...photos.map((p) => {
      const btn = el("button", { type: "button", "aria-label": p.caption || "Open photo" },
        [el("img", { src: p.image, alt: p.caption || "", loading: "lazy" })]);
      btn.addEventListener("click", () => { lbImg.src = p.image; lbImg.alt = p.caption || ""; lb.hidden = false; });
      return btn;
    }));
    const close = () => { lb.hidden = true; lbImg.src = ""; };
    $("lightboxClose").addEventListener("click", close);
    lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !lb.hidden) close(); });
    showSection("photos", true);
  }

  Promise.all([fetchJSON("/content/site.json"), fetchJSON("/content/gigs.json"), fetchJSON("/content/gallery.json")])
    .then(([site, gigs, gallery]) => { renderSite(site); renderGigs(gigs); renderGallery(gallery); });
})();
