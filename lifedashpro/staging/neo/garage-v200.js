(() => {
  // garage-data.ts
  var norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/([a-z])[\u0300-\u036f]+/g, "$1").normalize("NFC").replace(/\s+/g, " ").trim();
  var MAKE = {
    vw: /^(vw|volkswagen|volks wagen|фолксваген)$/,
    skoda: /^(skoda|шкода)$/,
    bmw: /^(bmw|бмв)$/,
    mercedes: /^(mercedes([ -]?benz)?|mb|мерцедес([ -]?бенц)?)$/,
    renault: /^(renault|рено)$/,
    audi: /^(audi|ауди)$/,
    toyota: /^(toyota|тојота|тоиота|тойота)$/,
    honda: /^(honda|хонда)$/,
    hyundai: /^(hyundai|хјундаи|хюндай|хундаи)$/,
    kia: /^(kia|киа)$/,
    nissan: /^(nissan|нисан)$/,
    peugeot: /^(peugeot|пежо)$/,
    dacia: /^(dacia|дачиа|дачија|дачия)$/,
    fiat: /^(fiat|фиат)$/,
    ford: /^(ford|форд)$/,
    opel: /^(opel|опел|vauxhall)$/,
    citroen: /^(citroen|ситроен)$/,
    seat: /^(seat|сеат)$/,
    mazda: /^(mazda|мазда)$/,
    tesla: /^(tesla|тесла)$/
  };
  var LIST = [
    {
      make: "vw",
      model: /t(o|u|ou)ran|т(о|у|оу)ран/,
      from: 2003,
      to: 2015,
      img: { key: "touran_1", label: "Volkswagen Touran I", source: "touran_1.webp" },
      paint: { black: "touran_1_black.webp", blue: "touran_1_blue.webp", red: "touran_1_red.webp", silver: "touran_1_silver.webp", white: "touran_1_white.webp" }
    },
    { make: "vw", model: /t(o|u|ou)ran|т(о|у|оу)ран/, from: 2016, img: { key: "touran_2", label: "Volkswagen Touran II", source: "touran_2.webp" } },
    { make: "vw", model: /polo|поло/, from: 2018, img: { key: "polo_6", label: "Volkswagen Polo VI", source: "polo_6.webp" } },
    { make: "vw", model: /polo|поло/, from: 2009, to: 2017, img: { key: "polo_5", label: "Volkswagen Polo V", source: "polo_5.webp" } },
    { make: "vw", model: /golf|голф/, not: /plus|плус|sportsvan/, from: 2013, to: 2019, img: { key: "golf_7", label: "Volkswagen Golf VII", source: "golf_7.webp" } },
    { make: "vw", model: /golf|голф/, not: /plus|плус|sportsvan/, from: 2009, to: 2012, img: { key: "golf_6", label: "Volkswagen Golf VI", source: "golf_6.webp" } },
    { make: "vw", model: /golf|голф/, not: /plus|плус|sportsvan/, from: 2004, to: 2008, img: { key: "golf_5", label: "Volkswagen Golf V", source: "golf_5.webp" } },
    { make: "vw", model: /golf|голф/, not: /plus|плус|sportsvan/, from: 1997, to: 2003, img: { key: "golf_4", label: "Volkswagen Golf IV", source: "golf_4.webp" } },
    { make: "vw", model: /passat|пасат/, not: /\bcc\b/, from: 2015, to: 2023, img: { key: "passat_b8", label: "Volkswagen Passat B8", source: "passat_b8.webp" } },
    { make: "vw", model: /passat|пасат/, not: /\bcc\b/, from: 2005, to: 2010, img: { key: "passat_b6", label: "Volkswagen Passat B6", source: "passat_b6.webp" } },
    { make: "vw", model: /tiguan|тигуан/, from: 2016, to: 2023, img: { key: "tiguan_2", label: "Volkswagen Tiguan II", source: "tiguan_2.webp" } },
    { make: "vw", model: /caddy|кеди|кади/, from: 2015, to: 2020, img: { key: "caddy_4", label: "Volkswagen Caddy IV", source: "caddy_4.webp" } },
    { make: "vw", model: /multivan|мултиван|caravelle|каравел|\bt6/, from: 2015, to: 2021, img: { key: "multivan_t6", label: "Volkswagen Multivan T6", source: "multivan_t6.webp" } },
    { make: "vw", model: /\bid[. ]?3\b/, from: 2020, img: { key: "id3", label: "Volkswagen ID.3", source: "id3.webp" } },
    { make: "skoda", model: /octavia|октави[јя]а?/, from: 2013, to: 2019, img: { key: "octavia_3", label: "Škoda Octavia III", source: "octavia_3.webp" } },
    { make: "skoda", model: /octavia|октави[јя]а?/, from: 2004, to: 2012, img: { key: "octavia_2", label: "Škoda Octavia II", source: "octavia_2.webp" } },
    { make: "skoda", model: /superb|суперб/, from: 2015, to: 2023, img: { key: "superb_3", label: "Škoda Superb III", source: "superb_3.webp" } },
    { make: "skoda", model: /fabia|фаби[јя]?а?/, from: 2015, to: 2021, img: { key: "fabia_3", label: "Škoda Fabia III", source: "fabia_3.webp" } },
    { make: "bmw", model: /^(3|3 ?er|3[ -]?series|3 ?сери[јя]а?|серија 3|serija 3|3[1-4]\d[a-z]{0,2}|f30|f31)(?![\w])/, from: 2012, to: 2018, img: { key: "bmw3_f30", label: "BMW 3 F30", source: "bmw3_f30.webp" } },
    { make: "bmw", model: /^(3|3 ?er|3[ -]?series|3 ?сери[јя]а?|серија 3|serija 3|3[1-4]\d[a-z]{0,2}|e90|e91)(?![\w])/, from: 2005, to: 2011, img: { key: "bmw3_e90", label: "BMW 3 E90", source: "bmw3_e90.webp" } },
    { make: "bmw", model: /^(5|5 ?er|5[ -]?series|5 ?сери[јя]а?|серија 5|serija 5|5[1-5]\d[a-z]{0,2}|g30|g31)(?![\w])/, from: 2017, to: 2023, img: { key: "bmw5_g30", label: "BMW 5 G30", source: "bmw5_g30.webp" } },
    { make: "bmw", model: /^(x|икс|х) ?3(?!\d)/, from: 2018, to: 2024, img: { key: "x3_g01", label: "BMW X3 G01", source: "x3_g01.webp" } },
    { make: "mercedes", model: /^glc/, from: 2015, to: 2022, img: { key: "glc", label: "Mercedes-Benz GLC", source: "glc.webp" } },
    { make: "mercedes", model: /^(c|ц)[ -]?(class|klasse?|klasa|класа|\d{3})/, from: 2014, to: 2021, img: { key: "c_w205", label: "Mercedes-Benz C W205", source: "c_w205.webp" } },
    { make: "mercedes", model: /^(e|е)[ -]?(class|klasse?|klasa|класа|\d{3})/, from: 2009, to: 2016, img: { key: "e_w212", label: "Mercedes-Benz E W212", source: "e_w212.webp" } },
    { make: "mercedes", model: /sprinter|спринтер/, from: 2018, img: { key: "sprinter", label: "Mercedes-Benz Sprinter", source: "sprinter.webp" } },
    { make: "audi", model: /^(a|а)[ -]?4(?!\d)/, from: 2015, to: 2024, img: { key: "a4_b9", label: "Audi A4 B9", source: "a4_b9.webp" } },
    { make: "audi", model: /^(a|а)[ -]?3(?!\d)/, from: 2012, to: 2020, img: { key: "a3_8v", label: "Audi A3 8V", source: "a3_8v.webp" } },
    { make: "audi", model: /^(a|а)[ -]?6(?!\d)/, from: 2011, to: 2018, img: { key: "a6_c7", label: "Audi A6 C7", source: "a6_c7.webp" } },
    { make: "audi", model: /^(q|ку)[ -]?5(?!\d)/, from: 2017, to: 2024, img: { key: "q5_fy", label: "Audi Q5 FY", source: "q5_fy.webp" } },
    { make: "renault", model: /clio|клио/, from: 2019, img: { key: "clio_5", label: "Renault Clio V", source: "clio_5.webp" } },
    { make: "renault", model: /megane|меган/, not: /scenic|сценик|e-?tech/, from: 2016, to: 2023, img: { key: "megane_4", label: "Renault Mégane IV", source: "megane_4.webp" } },
    { make: "toyota", model: /corolla|корола/, not: /cross|verso|крос|версо/, from: 2019, img: { key: "corolla_e210", label: "Toyota Corolla E210", source: "corolla_e210.webp" } },
    { make: "toyota", model: /rav ?-?4|рав ?4/, from: 2019, to: 2025, img: { key: "rav4_5", label: "Toyota RAV4 V", source: "rav4_5.webp" } },
    { make: "honda", model: /civic|[сц]ивик/, from: 2017, to: 2021, img: { key: "civic_10", label: "Honda Civic X", source: "civic_10.webp" } },
    { make: "hyundai", model: /tu[cs]+on|тусон|туксон/, from: 2021, img: { key: "tucson_4", label: "Hyundai Tucson IV", source: "tucson_4.webp" } },
    { make: "kia", model: /sportage|спорти[џд]ж?/, from: 2022, img: { key: "sportage_5", label: "Kia Sportage V", source: "sportage_5.webp" } },
    { make: "nissan", model: /qas?hqai|кашка[иј]/, from: 2014, to: 2021, img: { key: "qashqai_2", label: "Nissan Qashqai II", source: "qashqai_2.webp" } },
    { make: "peugeot", model: /^e?-?208(?!\d)/, from: 2020, img: { key: "p208_2", label: "Peugeot 208 II", source: "p208_2.webp" } },
    { make: "dacia", model: /duster|дастер/, from: 2018, to: 2023, img: { key: "duster_2", label: "Dacia Duster II", source: "duster_2.webp" } },
    { make: "dacia", model: /sandero|сандеро/, from: 2021, img: { key: "sandero_3", label: "Dacia Sandero III", source: "sandero_3.webp" } },
    { make: "fiat", model: /^500(?!\d| ?[lxe]\b)/, from: 2007, to: 2024, img: { key: "fiat500", label: "Fiat 500", source: "fiat500.webp" } },
    { make: "ford", model: /focus|фокус/, not: /c-?max/, from: 2011, to: 2018, img: { key: "focus_3", label: "Ford Focus III", source: "focus_3.webp" } },
    { make: "ford", model: /(transit|транзит).*(custom|кастом)|tourneo custom/, from: 2013, to: 2023, img: { key: "transit_custom_1", label: "Ford Transit Custom", source: "transit_custom_1.webp" } },
    { make: "opel", model: /astra|астра/, from: 2016, to: 2021, img: { key: "astra_k", label: "Opel Astra K", source: "astra_k.webp" } },
    { make: "opel", model: /corsa|корса/, from: 2015, to: 2019, img: { key: "corsa_e", label: "Opel Corsa E", source: "corsa_e.webp" } },
    { make: "citroen", model: /^(c|ц) ?3(?!\d)/, not: /picasso|пикасо|aircross/, from: 2017, to: 2024, img: { key: "c3_3", label: "Citroën C3 III", source: "c3_3.webp" } },
    { make: "seat", model: /leon|леон/, from: 2013, to: 2020, img: { key: "leon_3", label: "SEAT León III", source: "leon_3.webp" } },
    { make: "mazda", model: /^(cx|цх)[ -]?5(?!\d)/, from: 2017, to: 2025, img: { key: "cx5_2", label: "Mazda CX-5 II", source: "cx5_2.webp" } },
    { make: "tesla", model: /model ?3|модел ?3|^3$/, from: 2017, to: 2023, img: { key: "model3", label: "Tesla Model 3", source: "model3.webp" } }
  ];
  var PAINT = { "#2A2E35": "black", "#2F6FD6": "blue", "#D33A3A": "red", "#C9CFD5": "silver", "#F4F6F8": "white" };
  function garageImageFor(make2, model, year, colorHex) {
    const mk = norm(make2), md = norm(model);
    if (!mk || !md) return null;
    const y = Number(String(year || "").slice(0, 4));
    for (const x of LIST) {
      if (x.not?.test(md) || !x.model.test(md) || !MAKE[x.make].test(mk)) continue;
      if (y > 1950 && (y < x.from || x.to && y > x.to)) continue;
      const c = PAINT[String(colorHex || "").toUpperCase()], painted = c ? x.paint?.[c] : void 0;
      return painted ? { ...x.img, key: `${x.img.key}_${c}`, source: painted } : x.img;
    }
    return null;
  }
  function vehicleColorHex(name) {
    const n = String(name || "").trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/i.test(n)) return n;
    const map = {
      silver: "#C9CFD5",
      srebrena: "#C9CFD5",
      silber: "#C9CFD5",
      grey: "#8A939E",
      gray: "#8A939E",
      grau: "#8A939E",
      siva: "#8A939E",
      black: "#2A2E35",
      schwarz: "#2A2E35",
      crna: "#2A2E35",
      white: "#F4F6F8",
      weiss: "#F4F6F8",
      weiß: "#F4F6F8",
      bela: "#F4F6F8",
      blue: "#2F6FD6",
      blau: "#2F6FD6",
      sina: "#2F6FD6",
      red: "#D33A3A",
      rot: "#D33A3A",
      crvena: "#D33A3A",
      green: "#2F8F5B",
      grün: "#2F8F5B",
      zelena: "#2F8F5B",
      yellow: "#F2C230",
      orange: "#F08A2A",
      brown: "#7A5235",
      beige: "#D9C7A5"
    };
    if (map[n]) return map[n];
    const RULES = [
      [/сребр|srebr|silver|silber/, "#C9CFD5"],
      [/сив|siv|gr[ae]y|grau|grafit|graphit|графит|antra|антра/, "#8A939E"],
      [/црн|crn|черн|чер[еа]н|black|schwarz/, "#2A2E35"],
      [/бел|бял|bel[aoi]|bijel|white|wei(ss|ß)/, "#F4F6F8"],
      [/син|plav|плав|sin[aio]|blue|blau/, "#2F6FD6"],
      [/црвен|crven|черв|(^|[ -])(red|rot)/, "#D33A3A"],
      [/зелен|zelen|green|grün/, "#2F8F5B"],
      [/жолт|žut|zolt|жълт|yellow|gelb/, "#F2C230"],
      [/портокал|narand|oran[gž]/, "#F08A2A"],
      [/кафе|kafe|braon|кафяв|brown|braun/, "#7A5235"],
      [/беж|be[žz]|beige/, "#D9C7A5"]
    ];
    return RULES.find((r) => r[0].test(n))?.[1] || "#C9CFD6";
  }

  // garage.ts
  var t = (k, v) => window.LDPNeoText.t(k, v);
  var text = (v) => String(v ?? "").trim();
  var own = /* @__PURE__ */ new Map();
  var who = "";
  function fresh() {
    const id = window.LifeDashDashboardBridge.identity() || "";
    if (id !== who) {
      for (const p of own.values()) p.then((u) => URL.revokeObjectURL(u)).catch(() => {
      });
      own.clear();
      who = id;
    }
  }
  function photo(v) {
    fresh();
    const p = v?.photo;
    if (!p?.id || !p.storagePath) return null;
    if (!own.has(p.id)) {
      const j = window.LDPNeoVehiclePhotos.read(v.id).then((b) => URL.createObjectURL(b));
      own.set(p.id, j);
      j.catch(() => own.delete(p.id));
    }
    return own.get(p.id);
  }
  var garage = (v) => {
    const g = garageImageFor(text(v.brand), text(v.model) || text(v.name), v.year, vehicleColorHex(v.color));
    return g ? { url: "./neo/cars/" + g.source, label: g.label } : null;
  };
  var flat = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  var BAD = /(interior|innenraum|cockpit|dashboard|engine|motor|logo|badge|emblem|heck|rear|seat|trunk|kofferraum|\.svg$)/i;
  var wiki = /* @__PURE__ */ new Map();
  function fromWiki(v) {
    const mk = text(v.brand), md = text(v.model), y = Number(text(v.year).slice(0, 4));
    if (!mk || !md) return Promise.resolve(null);
    const key = [mk, md, y || ""].join("|");
    if (wiki.has(key)) return wiki.get(key);
    const job = (async () => {
      const q = new URLSearchParams({ action: "query", generator: "search", gsrsearch: mk + " " + md + (y > 1950 ? " " + y + " generation" : " car"), gsrlimit: "6", prop: "pageimages|info", inprop: "url", piprop: "thumbnail|name", pithumbsize: "640", format: "json", origin: "*" });
      const r = await fetch("https://en.wikipedia.org/w/api.php?" + q);
      if (!r.ok) throw Error("wiki");
      const pages = Object.values((await r.json())?.query?.pages || {}).sort((a, b) => a.index - b.index);
      const hit = pages.find((p) => p.thumbnail?.source && flat(p.title).startsWith(flat(mk)) && !/^list of|disambiguation/i.test(p.title) && !BAD.test(p.pageimage || ""));
      return hit && /^https:\/\/upload\.wikimedia\.org\//.test(hit.thumbnail.source) ? { url: hit.thumbnail.source, page: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(hit.pageimage) } : null;
    })();
    wiki.set(key, job);
    job.catch(() => wiki.delete(key));
    return job;
  }
  var make = (tag, cls = "", s) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (s !== void 0) n.textContent = s;
    return n;
  };
  function picture(v, credit = false) {
    const box = make("span", "neo-car"), name = text(v.name) || [v.brand, v.model].filter(Boolean).join(" ");
    const show = (url, kind) => {
      const i = make("img");
      i.alt = name;
      i.loading = "lazy";
      i.decoding = "async";
      i.onerror = () => {
        if (kind !== "drawing") next(kind);
      };
      i.src = url;
      box.className = "neo-car is-" + kind;
      box.replaceChildren(i);
      return i;
    };
    const drawing = () => {
      box.className = "neo-car is-drawing";
      const x = document.createElement("template");
      x.innerHTML = window.LDPNeoAssets.ART.car;
      box.replaceChildren(x.content.firstElementChild);
    };
    const next = (after) => {
      if (after === "") {
        const p = photo(v);
        if (p) {
          box.classList.add("is-wait");
          p.then((u) => show(u, "photo"), () => next("photo"));
          return;
        }
        after = "photo";
      }
      if (after === "photo") {
        const g = garage(v);
        if (g) {
          show(g.url, "garage");
          return;
        }
        after = "garage";
      }
      if (after === "garage") {
        drawing();
        fromWiki(v).then((w) => {
          if (!w) return;
          show(w.url, "wiki");
          if (credit) {
            const a = make("a", "neo-credit", "Wikimedia Commons");
            a.href = w.page;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            box.append(a);
          }
        }).catch(() => {
        });
        return;
      }
      drawing();
    };
    next("");
    return box;
  }
  async function shrink(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(Error("image")), "image/jpeg", 0.78));
  }
  function panel(v) {
    const f = make("figure", "neo-carpanel"), bar = make("div", "neo-caracts"), msg = make("p", "neo-carmsg"), input = make("input");
    msg.setAttribute("role", "status");
    input.type = "file";
    input.accept = "image/*";
    input.hidden = true;
    f.append(picture(v, true), bar, msg, input);
    const b = (label, fn, cls = "secondary") => {
      const x = make("button", cls + " mob138-action", label);
      x.type = "button";
      x.onclick = fn;
      bar.append(x);
      return x;
    };
    const has = Boolean(v.photo?.id), busy = (on) => bar.querySelectorAll("button").forEach((x) => {
      x.disabled = on;
    });
    const run = async (job) => {
      busy(true);
      msg.textContent = t("saving");
      try {
        await job();
        document.dispatchEvent(new CustomEvent("lifedash:vehicle-saved", { detail: { id: v.id } }));
      } catch (e) {
        busy(false);
        msg.textContent = t(e?.message === "quota" ? "photoQuota" : e?.message === "image" ? "photoBad" : "photoFail");
      }
    };
    b("📷 " + t(has ? "photoChange" : "photoAdd"), () => input.click());
    if (has) b("× " + t("photoRemove"), () => {
      if (confirm(t("photoAsk"))) run(() => window.LDPNeoVehiclePhotos.remove(v.id));
    }, "danger");
    input.onchange = () => {
      const file = input.files?.[0];
      input.value = "";
      if (!file) return;
      run(async () => {
        let x;
        try {
          x = await shrink(file);
        } catch {
          throw Error("image");
        }
        await window.LDPNeoVehiclePhotos.save(v.id, x);
      });
    };
    return f;
  }
  window.LDPNeoGarage = Object.freeze({ picture, panel, garage, hasPhoto: (v) => Boolean(v?.photo?.storagePath) });
})();
