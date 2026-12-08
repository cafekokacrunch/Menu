(function () {
  const $ = (s) => document.querySelector(s);
  const money = (n) => SETTINGS.currency + n.toLocaleString("en-IN");
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  // Flatten menu with ids
  const items = {};
  MENU.forEach((cat) =>
    cat.items.forEach((it) => {
      it.id = slug(cat.category + "-" + it.name);
      it.category = cat.category;
      it.storeOnly = !!cat.storeOnly;
      items[it.id] = it;
    })
  );

  // ---------- State ----------
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem("kc-cart") || "{}"); } catch (e) {}
  Object.keys(cart).forEach((id) => { if (!items[id] || items[id].storeOnly) delete cart[id]; });
  let filter = "all";
  let query = "";
  let location = null; // {lat, lng, acc}

  const save = () => { try { localStorage.setItem("kc-cart", JSON.stringify(cart)); } catch (e) {} };
  const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
  const total = () => Object.entries(cart).reduce((s, [id, q]) => s + items[id].price * q, 0);

  // ---------- Header ----------
  document.title = SETTINGS.cafeName + " · Order Online";
  $("#cafe-name").textContent = SETTINGS.cafeName;
  $("#tagline").textContent = SETTINGS.tagline;
  $("#delivery-note").textContent = SETTINGS.deliveryNote;
  $("#upi-text").textContent = SETTINGS.upiNote;
  $("#phone-display").textContent = SETTINGS.phoneDisplay;
  $("#call-link").href = "tel:+" + SETTINGS.whatsappNumber;
  $("#ig-link").href = SETTINGS.instagram;
  $("#fb-link").href = SETTINGS.facebook;

  // ---------- Menu rendering ----------
  function controlHTML(id) {
    if (items[id].storeOnly) return `<span class="store-tag">In store</span>`;
    const q = cart[id] || 0;
    if (!q) return `<button class="add-btn" data-add="${id}">ADD</button>`;
    return `<div class="qty"><button data-dec="${id}" aria-label="Remove one">−</button><span>${q}</span><button data-inc="${id}" aria-label="Add one">+</button></div>`;
  }

  function badgeHTML(it) {
    if (it.badge === "special") return `<span class="badge special" title="House Special">♛</span>`;
    if (it.badge === "musttry") return `<span class="badge musttry" title="Must Try">★</span>`;
    return "";
  }

  function renderMenu() {
    const q = query.trim().toLowerCase();
    let html = "";
    let nav = "";
    MENU.forEach((cat) => {
      const list = cat.items.filter(
        (it) =>
          (filter === "all" || it.type === filter) &&
          (!q || it.name.toLowerCase().includes(q) || (it.desc || "").toLowerCase().includes(q))
      );
      if (!list.length) return;
      const cid = slug(cat.category);
      nav += `<a href="#${cid}" data-cat="${cid}">${cat.category}</a>`;
      html += `<section class="category${cat.storeOnly ? " store-only" : ""}" id="${cid}"><h2>${cat.category}</h2>`;
      if (cat.storeOnly) html += `<p class="store-note">🏪 ${STORE_ONLY_NOTE}</p>`;
      html += `<div class="items">`;
      list.forEach((it) => {
        html += `<article class="item">
          <div class="item-info">
            <div class="item-name"><span class="dot ${it.type}" title="${it.type === "veg" ? "Veg" : "Non-veg"}"></span>${badgeHTML(it)}${it.name}</div>
            ${it.desc ? `<p class="item-desc">${it.desc}</p>` : ""}
            <div class="item-price">${money(it.price)}</div>
          </div>
          <div class="ctl" data-ctl="${it.id}">${controlHTML(it.id)}</div>
        </article>`;
      });
      html += `</div></section>`;
    });
    $("#menu").innerHTML = html || `<p class="empty">No items match your search.</p>`;
    $("#cat-nav").innerHTML = nav;
    observeCategories();
  }

  function refreshControls() {
    document.querySelectorAll("[data-ctl]").forEach((el) => (el.innerHTML = controlHTML(el.dataset.ctl)));
  }

  // ---------- Cart ----------
  function change(id, delta) {
    cart[id] = (cart[id] || 0) + delta;
    if (cart[id] <= 0) delete cart[id];
    save();
    refreshControls();
    renderCart();
  }

  // ---------- Promo codes (checked by hash so codes aren't readable on the page) ----------
  const PROMOS = { 1968017013: { label: "KFINTECH", pct: 11, min: 300 } };
  const hashCode = (str) => { let h = 5381; for (const c of str) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h; };
  let promo = null;
  const discount = () => (promo && total() >= promo.min ? Math.round((total() * promo.pct) / 100) : 0);
  const payable = () => total() - discount();

  function renderTotals() {
    const d = discount();
    document.querySelectorAll(".discount-row").forEach((r) => r.classList.toggle("hidden", !d));
    document.querySelectorAll(".subtotal").forEach((el) => (el.textContent = money(total())));
    document.querySelectorAll(".discount").forEach((el) => (el.textContent = "−" + money(d)));
    document.querySelectorAll(".discount-label").forEach((el) => (el.textContent = promo ? `Discount (${promo.pct}% · ${promo.label})` : "Discount"));
    $("#cart-total").textContent = money(payable());
    $("#checkout-total").textContent = money(payable());
    $("#cart-bar-total").textContent = money(payable());
    const msg = $("#promo-msg");
    if (promo) {
      msg.classList.remove("hidden");
      msg.classList.toggle("bad", !d);
      msg.textContent = d
        ? `Code applied: ${promo.pct}% off (you save ${money(d)})`
        : `Add ${money(promo.min - total())} more to use this code (minimum order ${money(promo.min)}).`;
    }
  }

  $("#promo-toggle").addEventListener("click", () => {
    $("#promo-box").classList.toggle("hidden");
    $("#promo-input").focus();
  });
  function applyPromo() {
    const code = $("#promo-input").value.trim().toLowerCase();
    const msg = $("#promo-msg");
    if (!code) return;
    promo = PROMOS[hashCode(code)] || null;
    if (!promo) {
      msg.textContent = "Sorry, that code isn't valid.";
      msg.classList.add("bad");
      msg.classList.remove("hidden");
    }
    renderTotals();
  }
  $("#promo-apply").addEventListener("click", applyPromo);
  $("#promo-input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); applyPromo(); } });

  function renderCart() {
    const n = count();
    $("#cart-bar").classList.toggle("hidden", n === 0);
    $("#cart-bar-count").textContent = n + (n === 1 ? " item" : " items");
    $("#cart-bar-total").textContent = money(total());
    renderTotals();

    const ids = Object.keys(cart);
    $("#cart-list").innerHTML = ids.length
      ? ids.map((id) => {
          const it = items[id];
          return `<li>
            <div><div class="ci-name"><span class="dot ${it.type}"></span>${it.name}</div>
            <div class="ci-price">${money(it.price)} × ${cart[id]} = ${money(it.price * cart[id])}</div></div>
            <div class="ctl">${controlHTML(id)}</div>
          </li>`;
        }).join("")
      : `<li class="muted">Your cart is empty.</li>`;
    $("#to-checkout").disabled = !ids.length;
    if (!ids.length && !$("#drawer").classList.contains("hidden") && $("#done-view").classList.contains("hidden")) showView("cart");
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-add],[data-inc],[data-dec]");
    if (!t) return;
    if (t.dataset.add) change(t.dataset.add, 1);
    if (t.dataset.inc) change(t.dataset.inc, 1);
    if (t.dataset.dec) change(t.dataset.dec, -1);
  });

  // ---------- Filters & search ----------
  document.querySelectorAll(".chip").forEach((c) =>
    c.addEventListener("click", () => {
      document.querySelectorAll(".chip").forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
      filter = c.dataset.filter;
      renderMenu();
    })
  );
  $("#search").addEventListener("input", (e) => { query = e.target.value; renderMenu(); });

  // Highlight active category while scrolling
  let observer;
  function observeCategories() {
    if (observer) observer.disconnect();
    if (!("IntersectionObserver" in window)) return;
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          document.querySelectorAll(".cat-nav a").forEach((a) => {
            const on = a.dataset.cat === en.target.id;
            a.classList.toggle("active", on);
            if (on) a.scrollIntoView({ block: "nearest", inline: "center" });
          });
        });
      },
      { rootMargin: "-160px 0px -60% 0px" }
    );
    document.querySelectorAll(".category").forEach((s) => observer.observe(s));
  }

  // ---------- Drawer ----------
  function showView(v) {
    $("#cart-view").classList.toggle("hidden", v !== "cart");
    $("#checkout-view").classList.toggle("hidden", v !== "checkout");
    $("#done-view").classList.toggle("hidden", v !== "done");
    $("#drawer-title").textContent = v === "checkout" ? "Order details" : v === "done" ? "Order sent" : "Your order";
    $("#drawer").scrollTop = 0;
  }
  function openDrawer(v) {
    showView(v || "cart");
    $("#drawer").classList.remove("hidden");
    $("#overlay").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }
  function closeDrawer() {
    $("#drawer").classList.add("hidden");
    $("#overlay").classList.add("hidden");
    document.body.style.overflow = "";
  }
  $("#cart-bar").addEventListener("click", () => openDrawer("cart"));
  $("#close-drawer").addEventListener("click", closeDrawer);
  $("#overlay").addEventListener("click", closeDrawer);
  $("#to-checkout").addEventListener("click", () => showView("checkout"));
  $("#back-to-cart").addEventListener("click", () => showView("cart"));
  $("#new-order").addEventListener("click", () => { closeDrawer(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

  // ---------- Checkout: order type, location, arrival ----------
  const form = $("#checkout-form");
  try {
    const saved = JSON.parse(localStorage.getItem("kc-customer") || "{}");
    ["name", "phone"].forEach((k) => { if (saved[k]) form.elements[k].value = saved[k]; });
  } catch (e) {}

  const needsLocation = () => orderType() === "Delivery";
  function setLocationEnabled(on) {
    const box = document.querySelector(".location-box");
    box.classList.toggle("disabled", !on);
    $("#get-location").disabled = !on;
    if (!on) box.classList.remove("invalid");
  }
  setLocationEnabled(false);
  const orderType = () => (form.querySelector('input[name="orderType"]:checked') || {}).value || "";
  form.querySelectorAll('input[name="orderType"]').forEach((r) =>
    r.addEventListener("change", () => {
      $("#guests-wrap").classList.toggle("hidden", orderType() !== "Dine-in");
      setLocationEnabled(needsLocation());
      $(".order-type").classList.remove("invalid");
    })
  );
  form.elements.arrival.addEventListener("change", () => {
    $("#custom-time-wrap").classList.toggle("hidden", form.elements.arrival.value !== "custom");
    form.elements.arrival.classList.remove("invalid");
    updateArrivalHint();
  });
  form.elements.arrivalTime.addEventListener("input", updateArrivalHint);

  function distanceKm(a, b) {
    const R = 6371, rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // Road distance is usually ~1.4× the straight line in the city.
  const travelMins = () => (location && location.km != null ? Math.max(5, Math.round(((location.km * 1.4) / SETTINGS.travelSpeedKmh) * 60)) : null);
  const tooFar = () => SETTINGS.cafeLocation && location && location.km > SETTINGS.orderRadiusKm;
  const outOfRangeMsg = () =>
    `Sorry, you're about ${location.km.toFixed(1)} km away. Online pre-orders are open only within ${SETTINGS.orderRadiusKm} km of the cafe. You're welcome to visit us or call ${SETTINGS.phoneDisplay}.`;
  const mapsLink = () => `https://www.google.com/maps?q=${location.lat.toFixed(6)},${location.lng.toFixed(6)}`;
  const fmtTime = (d) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

  function arrivalDate() {
    const v = form.elements.arrival.value;
    if (!v) return null;
    if (v === "custom") {
      const t = form.elements.arrivalTime.value;
      if (!t) return null;
      const [h, m] = t.split(":").map(Number);
      const d = new Date();
      d.setHours(h, m, 0, 0);
      if (d < new Date(Date.now() - 5 * 60000)) d.setDate(d.getDate() + 1);
      return d;
    }
    return new Date(Date.now() + Number(v) * 60000);
  }

  function updateArrivalHint() {
    const hint = $("#arrival-hint");
    const d = arrivalDate();
    const tm = needsLocation() ? travelMins() : null;
    let txt = "";
    if (d) txt = `We'll have it ready by about ${fmtTime(d)}.`;
    if (d && tm) {
      const minsAway = Math.round((d - Date.now()) / 60000);
      if (minsAway < tm) txt += ` Heads up: from where you are it usually takes ~${tm} min to reach us.`;
    }
    hint.textContent = txt;
    hint.classList.toggle("hidden", !txt);
  }

  $("#get-location").addEventListener("click", () => {
    const box = document.querySelector(".location-box");
    const status = $("#loc-status");
    if (!navigator.geolocation) {
      status.textContent = "Your browser can't share location. Please try another browser or call us.";
      return;
    }
    status.textContent = "Getting your location… please tap Allow.";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        location = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy) };
        if (SETTINGS.cafeLocation) location.km = distanceKm(SETTINGS.cafeLocation, location);
        $("#get-location").textContent = "📍 Update location";
        if (tooFar()) {
          box.classList.remove("ok");
          box.classList.add("invalid");
          status.textContent = outOfRangeMsg();
          return;
        }
        box.classList.remove("invalid");
        box.classList.add("ok");
        $("#form-error").classList.add("hidden");
        const tm = travelMins();
        status.innerHTML = location.km != null
          ? `Location captured ✓ · ${location.km.toFixed(1)} km away · about <strong>${tm} min</strong> to reach us`
          : `Location captured ✓`;
        updateArrivalHint();
      },
      (err) => {
        status.textContent =
          err.code === 1
            ? "Location permission was blocked. Please allow location for this site in your browser settings and try again."
            : "Couldn't get your location. Please try again, ideally with GPS on.";
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });

  // ---------- Place order ----------
  let lastWaUrl = "";

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = form.elements;
    const err = $("#form-error");
    const problems = [];
    ["name", "phone"].forEach((k) => {
      const ok = f[k].value.trim() && f[k].checkValidity();
      f[k].classList.toggle("invalid", !ok);
      if (!ok) problems.push(k);
    });
    if (f.phone.value.replace(/\D/g, "").length < 10) { f.phone.classList.add("invalid"); if (!problems.includes("phone")) problems.push("phone"); }
    if (!orderType()) { $(".order-type").classList.add("invalid"); problems.push("type"); }
    if (needsLocation() && !location) { document.querySelector(".location-box").classList.add("invalid"); problems.push("location"); }
    const arr = arrivalDate();
    if (!arr) { f.arrival.classList.add("invalid"); f.arrivalTime.classList.toggle("invalid", f.arrival.value === "custom"); problems.push("arrival"); }
    if (!count()) problems.push("cart");

    if (problems.length) {
      const msgs = { name: "your name", phone: "a valid phone number", type: "Dine-in or Takeaway", location: "your current location (tap Share my location)", arrival: "when you'll reach the cafe", cart: "at least one item" };
      err.textContent = "Please add " + problems.map((p) => msgs[p]).join(", ") + ".";
      err.classList.remove("hidden");
      return;
    }
    if (needsLocation() && tooFar()) {
      err.textContent = outOfRangeMsg();
      err.classList.remove("hidden");
      return;
    }
    err.classList.add("hidden");

    try { localStorage.setItem("kc-customer", JSON.stringify({ name: f.name.value.trim(), phone: f.phone.value.trim() })); } catch (e2) {}

    const type = orderType();
    const tm = needsLocation() ? travelMins() : null;
    const orderId = "KC" + Date.now().toString().slice(-6);
    const lines = [];
    lines.push(`*New ${type.toUpperCase()} pre-order – ${SETTINGS.cafeName}*`);
    lines.push(`Order ID: ${orderId}`);
    lines.push(`*Order type: ${type === "Dine-in" ? "🍽️ DINE-IN (eating at the cafe)" : "🛍️ TAKEAWAY (parcel)"}*`);
    lines.push(`*Arriving: ~${fmtTime(arr)}*${f.arrival.value !== "custom" ? ` (in ${f.arrival.value} min)` : ""}`);
    if (tm) lines.push(`Travel time from customer: ~${tm} min (${location.km.toFixed(1)} km)`);
    if (type === "Dine-in") lines.push(`People: ${f.guests.value}`);
    lines.push("");
    lines.push("*Items*");
    Object.entries(cart).forEach(([id, q]) => {
      const it = items[id];
      lines.push(`• ${it.name} ${it.type === "veg" ? "(Veg)" : "(Non-veg)"} × ${q} = ${money(it.price * q)}`);
    });
    lines.push("");
    if (discount()) {
      lines.push(`Subtotal: ${money(total())}`);
      lines.push(`Coupon ${promo.label} (${promo.pct}% off): −${money(discount())}`);
    }
    lines.push(`*Total: ${money(payable())}*`);
    lines.push("Payment: UPI (staff will call to collect)");
    lines.push("");
    lines.push("*Customer*");
    lines.push(`Name: ${f.name.value.trim()}`);
    lines.push(`Phone: ${f.phone.value.trim()}`);
    if (needsLocation() && location) lines.push(`Location: ${mapsLink()}`);
    if (f.notes.value.trim()) { lines.push(""); lines.push(`Notes: ${f.notes.value.trim()}`); }

    lastWaUrl = `https://wa.me/${SETTINGS.whatsappNumber}?text=${encodeURIComponent(lines.join("\n"))}`;
    $("#resend-link").href = lastWaUrl;
    window.open(lastWaUrl, "_blank");

    cart = {};
    promo = null;
    $("#promo-input").value = "";
    $("#promo-msg").classList.add("hidden");
    save();
    refreshControls();
    renderCart();
    showView("done");
  });

  // ---------- Init ----------
  renderMenu();
  renderCart();
})();
