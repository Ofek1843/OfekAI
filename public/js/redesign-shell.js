(() => {
  let applyLanguageCopy = null;
  const languageModuleReady = import("./i18n.js?v=20261002-brand-quality-1")
    .then((module) => { applyLanguageCopy = module.applyDocumentTranslations; })
    .catch(() => {});
  const route = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
  const paperRoutes = new Set([
    "workout-builder.html", "workout-plan-generator.html", "manual-workout-builder.html",
    "my-workout-plans.html", "nutrition-builder.html", "results.html",
    "manual-nutrition-builder.html", "metabolism.html", "my-nutrition-plans.html", "progress.html",
    "workout-history.html", "exercise-progress.html", "workout-tracker.html",
    "social.html", "faq.html", "contact.html", "about.html",
    "accessibility.html", "community-guidelines.html", "copyright.html",
    "privacy.html", "refund-policy.html", "subprocessors.html",
    "subscription-policy.html", "terms.html",
  ]);
  // The workout wizard has moved to the paper UI. Loading the legacy ocean
  // sheet after its editorial sheet restores navy surfaces at equal specificity.
  if (!paperRoutes.has(route) && !document.querySelector('link[href*="v45-deep-ocean.css"]')) {
    const deepOceanStyles = document.createElement("link");
    deepOceanStyles.rel = "stylesheet";
    deepOceanStyles.href = "/css/v45-deep-ocean.css?v=20260914-i18n-dashboard-1";
    document.head.append(deepOceanStyles);
  }
  if (!document.querySelector('link[href*="product-motion-v47.css"]')) {
    const motionStyles = document.createElement("link");
    motionStyles.rel = "stylesheet";
    motionStyles.href = "/css/product-motion-v47.css?v=20260908-v47-choice-polish-2";
    document.head.append(motionStyles);
  }
  if (!document.querySelector('script[src*="product-motion-v47.js"]')) {
    const motionScript = document.createElement("script");
    motionScript.src = "/js/product-motion-v47.js?v=20260908-v47-choice-polish-2";
    document.head.append(motionScript);
  }
  if (!document.querySelector('link[href*="site-quality.css"]')) {
    const qualityStyles = document.createElement("link");
    qualityStyles.rel = "stylesheet";
    qualityStyles.href = "/css/site-quality.css?v=20261007-mobile-clarity-2";
    document.head.append(qualityStyles);
  }
  if (!document.querySelector('link[href*="navigation-light.css"]')) {
    const navigationStyles = document.createElement("link");
    navigationStyles.rel = "stylesheet";
    navigationStyles.href = "/css/navigation-light.css?v=20261031-brand";
    document.head.append(navigationStyles);
  }
  if ((paperRoutes.has(route) || route === "app.html") && !document.querySelector('link[href*="product-paper-routes.css"]')) {
    const paperStyles = document.createElement("link");
    paperStyles.rel = "stylesheet";
    paperStyles.href = "/css/product-paper-routes.css?v=20261017-nutrition-nav-1";
    document.head.append(paperStyles);
  }
  const protectedRoutes = new Set([
    "app.html",
    "daily-nutrition.html",
    "dashboard.html",
    "exercise-progress.html",
    "leaderboard.html",
    "leaderboard-admin.html",
    "log-workout.html",
    "manual-nutrition-builder.html",
    "metabolism.html",
    "manual-workout-builder.html",
    "my-nutrition-plans.html",
    "my-workout-plans.html",
    "my-workout-plans.html",
    "nutrition-builder.html",
    "progress.html",
    "results.html",
    "running.html",
    "social.html",
    "progress.html",
    "transformation-submit.html",
    "workout-builder.html",
    "workout-history.html",
    "workout-tracker.html",
  ]);
  const legalRoutes = new Set([
    "accessibility.html",
    "community-guidelines.html",
    "copyright.html",
    "privacy.html",
    "refund-policy.html",
    "subprocessors.html",
    "subscription-policy.html",
    "terms.html",
  ]);
  const lightCompositionRoutes = new Set([
    "index.html",
    "workout-builder.html",
    "auth.html",
    "auth-action.html",
    "billing-result.html",
    "contact.html",
    "faq.html",
    "nutrition-builder.html",
    "manual-nutrition-builder.html",
    "metabolism.html",
    "my-nutrition-plans.html",
    "results.html",
    "pricing.html",
    "social.html",
    "app.html",
    ...legalRoutes,
  ]);

  const routeGroup = (name) => {
    if (name === "dashboard.html" || name === "app.html") return "dashboard";
    if (/workout|exercise|running|log-workout/.test(name)) return "workouts";
    if (/nutrition|metabolism/.test(name)) return "nutrition";
    if (name === "results.html") return "results";
    if (/progress|transformation/.test(name)) return "progress";
    if (/social|leaderboard/.test(name)) return "messages";
    return "dashboard";
  };

  const translations = {
    en: {
      navigation: "Primary product navigation",
      brand: "FuelPhysique",
      dashboard: "Dashboard",
      workouts: "Workout Plans",
      nutrition: "Nutrition",
      progress: "Progress",
      results: "Results",
      messages: "Messages",
      menu: "Open menu",
      menuClose: "Close menu",
      menuTitle: "All features",
      menuPrimary: "Your day",
      menuBuild: "Build and track",
      menuAccount: "Account",
      buildWorkout: "Build a workout",
      buildNutrition: "Build nutrition",
      dailyNutrition: "Daily nutrition",
      tracker: "Workout tracker",
      history: "Workout history",
      settings: "Settings",
      plans: "Plans",
    },
    he: {
      navigation: "ניווט ראשי במוצר",
      brand: "FuelPhysique",
      dashboard: "לוח בקרה",
      workouts: "תוכניות אימון",
      nutrition: "תזונה",
      progress: "התקדמות",
      results: "תוצאות",
      messages: "הודעות",
      menu: "פתיחת תפריט",
      menuClose: "סגירת תפריט",
      menuTitle: "כל התכונות",
      menuPrimary: "היום שלך",
      menuBuild: "בנייה ומעקב",
      menuAccount: "חשבון",
      buildWorkout: "בניית תוכנית אימון",
      buildNutrition: "בניית תוכנית תזונה",
      dailyNutrition: "יומן תזונה יומי",
      tracker: "מעקב אימון",
      history: "היסטוריית אימונים",
      settings: "הגדרות",
      plans: "מסלולים",
    },
    es: {
      navigation: "Navegación principal del producto",
      brand: "FuelPhysique",
      dashboard: "Panel",
      workouts: "Planes de entrenamiento",
      nutrition: "Nutrición",
      progress: "Progreso",
      results: "Resultados",
      messages: "Mensajes",
      menu: "Abrir menú",
      menuClose: "Cerrar menú",
      menuTitle: "Todas las funciones",
      menuPrimary: "Tu día",
      menuBuild: "Crear y registrar",
      menuAccount: "Cuenta",
      buildWorkout: "Crear entrenamiento",
      buildNutrition: "Crear nutrición",
      dailyNutrition: "Nutrición diaria",
      tracker: "Registro de entrenamiento",
      history: "Historial de entrenamiento",
      settings: "Configuración",
      plans: "Planes",
    },
    fr: {
      navigation: "Navigation principale du produit",
      brand: "FuelPhysique",
      dashboard: "Tableau de bord",
      workouts: "Programmes",
      nutrition: "Nutrition",
      progress: "Progrès",
      results: "Résultats",
      messages: "Messages",
      menu: "Ouvrir le menu",
      menuClose: "Fermer le menu",
      menuTitle: "Toutes les fonctions",
      menuPrimary: "Votre journée",
      menuBuild: "Créer et suivre",
      menuAccount: "Compte",
      buildWorkout: "Créer un entraînement",
      buildNutrition: "Créer un plan nutritionnel",
      dailyNutrition: "Nutrition quotidienne",
      tracker: "Suivi d'entraînement",
      history: "Historique d'entraînement",
      settings: "Paramètres",
      plans: "Offres",
    },
    de: {
      navigation: "Hauptnavigation",
      brand: "FuelPhysique",
      dashboard: "Dashboard",
      workouts: "Trainingspläne",
      nutrition: "Ernährung",
      progress: "Fortschritt",
      results: "Ergebnisse",
      messages: "Nachrichten",
      menu: "Menü öffnen",
      menuClose: "Menü schließen",
      menuTitle: "Alle Funktionen",
      menuPrimary: "Dein Tag",
      menuBuild: "Erstellen und verfolgen",
      menuAccount: "Konto",
      buildWorkout: "Training erstellen",
      buildNutrition: "Ernährung erstellen",
      dailyNutrition: "Tägliche Ernährung",
      tracker: "Trainingstracker",
      history: "Trainingsverlauf",
      settings: "Einstellungen",
      plans: "Tarife",
    },
    ar: {
      navigation: "التنقل الرئيسي",
      brand: "FuelPhysique",
      dashboard: "لوحة التحكم",
      workouts: "خطط التدريب",
      nutrition: "التغذية",
      progress: "التقدم",
      results: "النتائج",
      messages: "الرسائل",
      menu: "فتح القائمة",
      menuClose: "إغلاق القائمة",
      menuTitle: "كل الميزات",
      menuPrimary: "يومك",
      menuBuild: "البناء والمتابعة",
      menuAccount: "الحساب",
      buildWorkout: "إنشاء تمرين",
      buildNutrition: "إنشاء تغذية",
      dailyNutrition: "التغذية اليومية",
      tracker: "متابعة التدريب",
      history: "سجل التمارين",
      settings: "الإعدادات",
      plans: "الخطط",
    },
    zh: {
      navigation: "主要产品导航",
      brand: "FuelPhysique",
      dashboard: "仪表板",
      workouts: "训练计划",
      nutrition: "营养",
      progress: "进度",
      results: "成果",
      messages: "消息",
      menu: "打开菜单",
      menuClose: "关闭菜单",
      menuTitle: "所有功能",
      menuPrimary: "你的今天",
      menuBuild: "创建与跟踪",
      menuAccount: "账户",
      buildWorkout: "创建训练",
      buildNutrition: "创建营养计划",
      dailyNutrition: "每日营养",
      tracker: "训练记录",
      history: "训练历史",
      settings: "设置",
      plans: "方案",
    },
  };
  const metabolismLabels={en:'Metabolism calculator (BMR)',he:'חישוב חילוף חומרים (BMR)',es:'Cálculo del metabolismo (BMR)',fr:'Calcul du métabolisme (BMR)',de:'Grundumsatz berechnen (BMR)',ar:'حساب الأيض (BMR)',zh:'基础代谢计算（BMR）'};
  for (const [language,copy] of Object.entries(translations)) copy.bmr=metabolismLabels[language]||metabolismLabels.en;
  const supportedLanguages = new Set(Object.keys(translations));
  const normalizeLanguage = (value) => supportedLanguages.has(value) ? value : "en";
  const isRtlLanguage = (value) => value === "he" || value === "ar";

  const addProductNavigation = (copy, language) => {
    if (!protectedRoutes.has(route) || document.querySelector(".fp-global-nav")) return;
    const active = routeGroup(route);
    const items = [
      ["dashboard", "/dashboard.html", copy.dashboard],
      ["workouts", "/my-workout-plans.html", copy.workouts],
      ["nutrition", "/my-nutrition-plans.html", copy.nutrition],
      ["progress", "/progress.html", copy.progress],
      ["messages", "/social.html", copy.messages],
    ];
    const nav = document.createElement("nav");
    nav.className = "fp-global-nav";
    nav.setAttribute("aria-label", copy.navigation);
    nav.dir = isRtlLanguage(language) ? "rtl" : "ltr";

    const menuButton = document.createElement("button");
    menuButton.className = "fp-global-menu-button";
    menuButton.type = "button";
    menuButton.setAttribute("aria-label", copy.menu);
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-controls", "fp-global-menu");
    for (let index = 0; index < 3; index += 1) {
      menuButton.append(document.createElement("span"));
    }
    nav.append(menuButton);

    const brand = document.createElement("a");
    brand.className = "fp-global-brand";
    brand.href = "/dashboard.html";
    if (route === "dashboard.html") {
      const fuel = document.createElement("span");
      fuel.className = "brand-fuel";
      fuel.textContent = "Fuel";
      const physique = document.createElement("span");
      physique.className = "brand-physique";
      physique.textContent = "Physique";
      brand.append(fuel, physique);
    } else {
      brand.textContent = copy.brand;
    }
    nav.append(brand);

    const list = document.createElement("div");
    list.className = "fp-global-links";
    for (const [key, href, label] of items) {
      const link = document.createElement("a");
      link.className = "fp-global-link";
      link.dataset.destination = key;
      link.href = href;
      link.textContent = label;
      if (key === active) link.setAttribute("aria-current", "page");
      list.append(link);
    }
    nav.append(list);

    const backdrop = document.createElement("button");
    backdrop.className = "fp-global-menu-backdrop";
    backdrop.type = "button";
    backdrop.hidden = true;
    backdrop.tabIndex = -1;
    backdrop.setAttribute("aria-label", copy.menuClose);
    nav.append(backdrop);

    const menu = document.createElement("div");
    menu.className = "fp-global-menu";
    menu.id = "fp-global-menu";
    menu.hidden = true;
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-modal", "true");
    menu.setAttribute("aria-label", copy.menuTitle);
    const menuHeader = document.createElement("div");
    menuHeader.className = "fp-global-menu-header";
    const menuHeading = document.createElement("strong");
    menuHeading.className = "fp-global-menu-title";
    menuHeading.dataset.menuHeading = "true";
    menuHeading.textContent = copy.menuTitle;
    const menuClose = document.createElement("button");
    menuClose.className = "fp-global-menu-close";
    menuClose.type = "button";
    menuClose.setAttribute("aria-label", copy.menuClose);
    menuClose.textContent = copy.menuClose;
    menuHeader.append(menuHeading, menuClose);
    menu.append(menuHeader);

    const menuGroups = [
      {
        key: "menuPrimary",
        items: [
          { key: "dashboard", href: "/dashboard.html", label: copy.dashboard },
          { key: "messages", href: "/social.html", label: copy.messages },
        ],
      },
      {
        key: "menuBuild",
        items: [
          { key: "buildWorkout", href: "/workout-builder.html", label: copy.buildWorkout },
          { key: "workouts", href: "/my-workout-plans.html", label: copy.workouts },
          { key: "tracker", href: "/workout-tracker.html", label: copy.tracker },
          { key: "history", href: "/workout-history.html", label: copy.history },
          { key: "buildNutrition", href: "/nutrition-builder.html", label: copy.buildNutrition },
          { key: "bmr", href: "/metabolism.html", label: copy.bmr },
          { key: "dailyNutrition", href: "/daily-nutrition.html", label: copy.dailyNutrition },
          { key: "nutrition", href: "/my-nutrition-plans.html", label: copy.nutrition },
          { key: "progress", href: "/progress.html", label: copy.progress },
          { key: "results", href: "/results.html", label: copy.results },
        ],
      },
      {
        key: "menuAccount",
        items: [
          { key: "settings", href: "/app.html?settings=open", label: copy.settings },
          { key: "plans", href: "/pricing.html", label: copy.plans },
        ],
      },
    ];
    for (const group of menuGroups) {
      const section = document.createElement("section");
      section.className = "fp-global-menu-group";
      const heading = document.createElement("p");
      heading.className = "fp-global-menu-group-title";
      heading.dataset.menuGroup = group.key;
      heading.textContent = copy[group.key];
      section.append(heading);
      for (const { key, href, label } of group.items) {
        const link = document.createElement("a");
        link.className = "fp-global-menu-link";
        link.dataset.menuKey = key;
        link.href = href;
        link.textContent = label;
        if (routeGroup(route) === key || (key === "dashboard" && active === "dashboard")) {
          link.setAttribute("aria-current", "page");
        }
        section.append(link);
      }
      menu.append(section);
    }
    nav.append(menu);

    let restoreFocus = null;
    const focusableSelector = "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])";
    const setMenuOpen = (open) => {
      if (open === !menu.hidden) return;
      if (open) restoreFocus = document.activeElement;
      menu.hidden = !open;
      backdrop.hidden = !open;
      menuButton.setAttribute("aria-expanded", open ? "true" : "false");
      menuButton.setAttribute("aria-label", open ? copy.menuClose : copy.menu);
      nav.classList.toggle("is-menu-open", open);
      document.body.classList.toggle("fp-global-menu-open", open);
      if (open) {
        window.requestAnimationFrame(() => menuClose.focus({ preventScroll: true }));
      } else if (restoreFocus instanceof HTMLElement) {
        restoreFocus.focus({ preventScroll: true });
      }
    };
    menuButton.addEventListener("click", () => setMenuOpen(menu.hidden));
    menuClose.addEventListener("click", () => setMenuOpen(false));
    backdrop.addEventListener("click", () => setMenuOpen(false));
    // Desktop wheel routing keeps the open menu independent from the page:
    // the menu panel consumes its own scroll, while the dimmed page area
    // remains a page scroll surface. Touch/mobile behavior stays unchanged.
    nav.addEventListener("wheel", (event) => {
      if (menu.hidden || event.ctrlKey || !window.matchMedia("(min-width: 761px)").matches) return;
      if (event.target.closest(".fp-global-menu")) return;
      event.preventDefault();
      window.scrollBy({ top: event.deltaY, left: 0, behavior: "auto" });
    }, { passive: false });
    document.addEventListener("click", (event) => {
      if (!menu.hidden && !nav.contains(event.target)) setMenuOpen(false);
    });
    document.addEventListener("keydown", (event) => {
      if (menu.hidden) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...menu.querySelectorAll(focusableSelector)].filter((node) => !node.hidden);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    document.body.insertBefore(nav, document.body.firstChild);
    document.body.classList.add("fp-product-shell-active");
  };

  const updateProductLanguage = (language) => {
    const safeLanguage = normalizeLanguage(language);
    const copy = translations[safeLanguage];
    const nav = document.querySelector(".fp-global-nav");
    if (!nav) return;
    nav.setAttribute("aria-label", copy.navigation);
    nav.dir = isRtlLanguage(safeLanguage) ? "rtl" : "ltr";
    const brand = nav.querySelector(".fp-global-brand");
    if (brand) {
      if (route === "dashboard.html") {
        const fuel = document.createElement("span");
        fuel.className = "brand-fuel";
        fuel.textContent = "Fuel";
        const physique = document.createElement("span");
        physique.className = "brand-physique";
        physique.textContent = "Physique";
        brand.replaceChildren(fuel, physique);
      } else {
        brand.textContent = copy.brand;
      }
    }
    for (const key of ["dashboard", "workouts", "nutrition", "progress", "messages"]) {
      const link = nav.querySelector(`[data-destination="${key}"]`);
      if (link) link.textContent = copy[key];
    }
    const menuButton = nav.querySelector(".fp-global-menu-button");
    if (menuButton) {
      const open = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-label", open ? copy.menuClose : copy.menu);
    }
    const menuTitle = nav.querySelector(".fp-global-menu");
    if (menuTitle) menuTitle.setAttribute("aria-label", copy.menuTitle);
    const menuHeading = nav.querySelector("[data-menu-heading]");
    if (menuHeading) menuHeading.textContent = copy.menuTitle;
    for (const key of ["menuPrimary", "menuBuild", "menuAccount"]) {
      const heading = nav.querySelector(`[data-menu-group="${key}"]`);
      if (heading) heading.textContent = copy[key];
    }
    const menuClose = nav.querySelector(".fp-global-menu-close");
    const backdrop = nav.querySelector(".fp-global-menu-backdrop");
    menuClose?.setAttribute("aria-label", copy.menuClose);
    if (menuClose) menuClose.textContent = copy.menuClose;
    backdrop?.setAttribute("aria-label", copy.menuClose);
    for (const key of ["dashboard", "buildWorkout", "workouts", "tracker", "buildNutrition", "bmr", "nutrition", "progress", "results", "messages", "history", "settings", "plans"]) {
      const link = nav.querySelector(`[data-menu-key="${key}"]`);
      if (link) link.textContent = copy[key];
    }
  };

  window.addEventListener("fuelphysique:languagechange", (event) => {
    updateProductLanguage(event.detail?.language);
  });

  const exposeIconActions = () => {
    const language = normalizeLanguage(localStorage.getItem("ofek-ai-language") || document.documentElement.lang);
    const actionLabels = {
      en: {
      "Start conversation": "New",
      "Back to conversations": "Back",
      "Friend options": "More",
      "Voice input": "Voice",
      "Switch to light mode": "Light mode",
      "Switch to dark mode": "Dark mode",
      "Toggle theme": "Theme",
      "Close": "Close",
      "Close profile preview": "Close",
      "Close preview": "Close",
      },
      he: {
        "Start conversation": "חדש",
        "Back to conversations": "חזרה",
        "Friend options": "עוד",
        "Voice input": "קול",
        "Switch to light mode": "מצב בהיר",
        "Switch to dark mode": "מצב כהה",
        "Toggle theme": "ערכת נושא",
        "Close": "סגירה",
        "Close profile preview": "סגירה",
        "Close preview": "סגירה",
      },
      es: {
        "Start conversation": "Nuevo",
        "Back to conversations": "Volver",
        "Friend options": "Más",
        "Voice input": "Voz",
        "Switch to light mode": "Modo claro",
        "Switch to dark mode": "Modo oscuro",
        "Toggle theme": "Tema",
        "Close": "Cerrar",
        "Close profile preview": "Cerrar",
        "Close preview": "Cerrar",
      },
      fr: {
        "Start conversation": "Nouveau",
        "Back to conversations": "Retour",
        "Friend options": "Plus",
        "Voice input": "Voix",
        "Switch to light mode": "Mode clair",
        "Switch to dark mode": "Mode sombre",
        "Toggle theme": "Thème",
        "Close": "Fermer",
        "Close profile preview": "Fermer",
        "Close preview": "Fermer",
      },
      de: {
        "Start conversation": "Neu",
        "Back to conversations": "Zurück",
        "Friend options": "Mehr",
        "Voice input": "Stimme",
        "Switch to light mode": "Heller Modus",
        "Switch to dark mode": "Dunkler Modus",
        "Toggle theme": "Design",
        "Close": "Schließen",
        "Close profile preview": "Schließen",
        "Close preview": "Schließen",
      },
      ar: {
        "Start conversation": "جديد",
        "Back to conversations": "رجوع",
        "Friend options": "المزيد",
        "Voice input": "صوت",
        "Switch to light mode": "الوضع الفاتح",
        "Switch to dark mode": "الوضع الداكن",
        "Toggle theme": "السمة",
        "Close": "إغلاق",
        "Close profile preview": "إغلاق",
        "Close preview": "إغلاق",
      },
      zh: {
        "Start conversation": "新建",
        "Back to conversations": "返回",
        "Friend options": "更多",
        "Voice input": "语音",
        "Switch to light mode": "浅色模式",
        "Switch to dark mode": "深色模式",
        "Toggle theme": "主题",
        "Close": "关闭",
        "Close profile preview": "关闭",
        "Close preview": "关闭",
      },
    };
    const labels = actionLabels[language] || actionLabels.en;
    // Theme controls own their label and state in theme-toggle.js.  Treating
    // them as generic icon actions overwrote “Light mode” / “Dark mode” with
    // “Theme” after the toggle initialized.
    document.querySelectorAll(".icon-button[aria-label], .composer-tool[aria-label], .send-button[aria-label], #voiceInputBtn[aria-label]").forEach((button) => {
      const replacement = labels[button.getAttribute("aria-label")];
      if (!replacement) return;
      button.setAttribute("aria-label", replacement);
      const themeLabel = button.matches("[data-theme-toggle]")
        ? button.querySelector("[data-theme-toggle-label]")
        : null;
      if (themeLabel) themeLabel.textContent = replacement;
      else button.textContent = replacement;
      button.classList.add("fp-text-action");
    });
    document.querySelectorAll(".dashboard-action, .builder-navigation a, .page-nav a, .top-nav a, .back-link, #mobileHistoryToggle").forEach((action) => {
      const walker = document.createTreeWalker(action, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        node.textContent = node.textContent.replace(/[\p{Extended_Pictographic}\uFE0F☰✦]/gu, "").replace(/\s{2,}/g, " ");
        node = walker.nextNode();
      }
    });
  };

  const prepareTables = () => {
    document.querySelectorAll("table").forEach((table) => {
      if (table.parentElement?.classList.contains("fp-table-scroll")) return;
      const wrapper = document.createElement("div");
      wrapper.className = "fp-table-scroll";
      table.parentNode.insertBefore(wrapper, table);
      wrapper.append(table);
    });
  };

  const setupPerformanceMotion = () => {
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reduced = reducedQuery.matches;
    document.documentElement.classList.toggle("fp-reduced-motion", reduced);

    const mark = (element, kind = "content", delay = 0) => {
      if (!element || element.classList.contains("fp-motion-target")) return;
      element.classList.add("fp-motion-target");
      element.dataset.fpMotion = kind;
      element.style.setProperty("--fp-motion-delay", `${Math.min(delay, 320)}ms`);
    };

    const markSequence = (selector, kind, step = 55, offset = 0) => {
      document.querySelectorAll(selector).forEach((element, index) => mark(element, kind, offset + index * step));
    };

    if (route === "index.html") {
      markSequence(".premium-card--programs", "train");
      markSequence(".premium-card--nutrition", "fuel");
      markSequence(".premium-card--progress, .results-grid", "track");
      markSequence(".premium-card--learning, .transformation-invite", "connect");
      markSequence(".platform-step", "content", 55);
    } else if (route === "dashboard.html") {
      markSequence(".next-workout-card, .schedule-card", "train", 60);
      markSequence(".nutrition-card", "fuel", 60, 60);
      markSequence(".stats-grid .card, .chart-card", "track", 45, 100);
      markSequence(".recent-card, .missed-card, .tools-accordion", "connect", 45, 150);
    } else if (/workout|exercise|running|log-workout/.test(route)) {
      markSequence(".builder-card, .wizard-step:not([hidden]), .panel, .focus-panel, .workout-card", "train", 55);
      markSequence(".chart, .muscle-volume-grid", "track", 55, 80);
    } else if (/nutrition/.test(route)) {
      markSequence(".builder-card, .target-section, .nutrition-summary", "fuel", 55);
      markSequence(".meal-card, .meal-section", "content", 45, 80);
    } else if (/progress|transformation/.test(route)) {
      markSequence(".stats-grid > *, .metric-card", "content", 45);
      markSequence(".chart-card, .chart, .progress-card", "track", 55, 60);
    } else if (/social|leaderboard/.test(route)) {
      markSequence(".conversation-rail", "connect");
      markSequence(".view-hero, .requests-grid, .social-section", "content", 45, 55);
    } else if (route === "auth.html" || route === "auth-action.html") {
      markSequence(".brand", "train");
      markSequence(".auth-panel, .auth-card, .action-container", "content", 45, 80);
    }

    const targets = [...document.querySelectorAll(".fp-motion-target")];
    if (reduced || !("IntersectionObserver" in window)) {
      targets.forEach((element) => element.classList.add("fp-motion-in"));
      return;
    }

    document.documentElement.classList.add("fp-motion-enabled");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("fp-motion-in");
        const chart = entry.target.matches(".chart, .activity-chart")
          ? entry.target
          : entry.target.querySelector(".chart, .activity-chart");
        chart?.classList.add("fp-chart-reveal");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.14, rootMargin: "0px 0px -4% 0px" });
    targets.forEach((element) => observer.observe(element));

    // A slow observer or restored background tab must never leave content
    // hidden. This is a visibility safety net, not a second animation.
    window.setTimeout(() => targets.forEach((element) => element.classList.add("fp-motion-in")), 1600);

    const metricSelector = [
      ".stats-grid strong",
      ".landing-stat strong",
      ".macro-grid strong",
      "[data-count-value]",
      ".metric-value",
      ".stat-value",
    ].join(",");
    const metricValues = new WeakMap();
    const animatingMetrics = new WeakSet();
    const animateMetric = (element) => {
      if (!element || reduced || element.children.length || animatingMetrics.has(element)) return;
      const finalText = element.textContent.trim();
      const match = finalText.match(/^([^0-9-]*)(-?\d+)([^0-9]*)$/);
      if (!match) return;
      const finalValue = Number(match[2]);
      if (!Number.isSafeInteger(finalValue)) return;
      const previous = metricValues.get(element);
      if (previous === finalValue) return;
      metricValues.set(element, finalValue);
      animatingMetrics.add(element);
      element.setAttribute("aria-label", finalText);
      const startValue = Number.isSafeInteger(previous) ? previous : 0;
      const started = performance.now();
      const duration = 460;
      const formatter = new Intl.NumberFormat(document.documentElement.lang || "en", { maximumFractionDigits: 0 });
      const tick = (now) => {
        const progress = Math.min(1, (now - started) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(startValue + (finalValue - startValue) * eased);
        element.textContent = `${match[1]}${formatter.format(current)}${match[3]}`;
        if (progress < 1) requestAnimationFrame(tick);
        else {
          element.textContent = finalText;
          animatingMetrics.delete(element);
          element.classList.add("fp-metric-updated");
          window.setTimeout(() => element.classList.remove("fp-metric-updated"), 320);
        }
      };
      requestAnimationFrame(tick);
    };

    const metricObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) animateMetric(entry.target);
      });
    }, { threshold: 0.6 });
    document.querySelectorAll(metricSelector).forEach((element) => metricObserver.observe(element));

    const enterDynamic = (element) => {
      if (!(element instanceof Element)) return;
      const candidates = element.matches(".exercise-row, .workout-card, .meal-card, .message-row, .history-card, .plan-card")
        ? [element]
        : [...element.querySelectorAll(".exercise-row, .workout-card, .meal-card, .message-row, .history-card, .plan-card")];
      candidates.forEach((candidate, index) => {
        candidate.classList.remove("fp-dynamic-entry");
        candidate.style.setProperty("--fp-motion-delay", `${Math.min(index * 45, 270)}ms`);
        requestAnimationFrame(() => candidate.classList.add("fp-dynamic-entry"));
      });
    };

    const mutationObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "childList") {
          record.addedNodes.forEach(enterDynamic);
          const metric = record.target instanceof Element ? record.target.closest(metricSelector) : null;
          if (metric) animateMetric(metric);
        }
      }
    });
    const motionRoot = document.querySelector("main") || document.body;
    mutationObserver.observe(motionRoot, { childList: true, subtree: true, characterData: true });

    document.addEventListener("change", (event) => {
      const selected = event.target.closest(".visual-choice-card, .focus-mode-card, .muscle-chip, .set-row");
      if (selected) {
        selected.classList.remove("fp-motion-selected");
        requestAnimationFrame(() => selected.classList.add("fp-motion-selected"));
      }
      if (event.target.matches(".set-complete") && event.target.checked) {
        const row = event.target.closest(".set-row");
        row?.classList.add("fp-set-complete");
        window.setTimeout(() => row?.classList.remove("fp-set-complete"), 420);
      }
    });

    document.addEventListener("click", (event) => {
      const muscle = event.target.closest(".muscle-chip, [data-muscle-region]");
      if (!muscle) return;
      muscle.classList.remove("fp-muscle-active");
      requestAnimationFrame(() => muscle.classList.add("fp-muscle-active"));
      window.setTimeout(() => muscle.classList.remove("fp-muscle-active"), 520);
    });
  };

  const boot = () => {
    const language = normalizeLanguage(localStorage.getItem("ofek-ai-language") || "en");
    const copy = translations[language];
    document.documentElement.lang = language;
    document.documentElement.dir = isRtlLanguage(language) ? "rtl" : "ltr";
    void languageModuleReady.then(() => applyLanguageCopy?.(language));
    document.body.classList.add("fp-redesign", `fp-route-${route.replace(/\.html$/, "").replace(/[^a-z0-9]+/g, "-")}`);
    if (!paperRoutes.has(route)) document.body.classList.add("fp-v45-deep-ocean");
    if (paperRoutes.has(route)) document.body.classList.add("fp-paper-route");
    document.body.classList.add(lightCompositionRoutes.has(route) ? "fp-composition-light" : "fp-composition-dark");
    if (legalRoutes.has(route)) document.body.classList.add("fp-legal-route");
    if (!protectedRoutes.has(route)) document.body.classList.add("fp-public-route");
    if (route === "my-workout-plans.html") {
      import("./plan-sidebar.mjs").then(module => module.mountPlanSidebar(language))
        .catch(() => addProductNavigation(copy, language));
    } else {
      addProductNavigation(copy, language);
    }
    exposeIconActions();
    const mainContent = document.querySelector("main");
    if (mainContent && !document.querySelector(".skip-link")) {
      if (!mainContent.id) mainContent.id = "mainContent";
      mainContent.setAttribute("tabindex", "-1");
      const skip = document.createElement("a");
      skip.className = "skip-link";
      skip.href = `#${mainContent.id}`;
      skip.textContent = language === "he" ? "דילוג לתוכן" : "Skip to content";
      document.body.prepend(skip);
    }
    window.setTimeout(exposeIconActions, 500);
    window.setTimeout(exposeIconActions, 1500);
    prepareTables();
    setupPerformanceMotion();
    requestAnimationFrame(() => document.documentElement.classList.add("fp-redesign-ready"));
  };

  window.addEventListener("ofekai:settings-saved", (event) => {
    const language = normalizeLanguage(event.detail?.language || "en");
    document.documentElement.lang = language;
    document.documentElement.dir = isRtlLanguage(language) ? "rtl" : "ltr";
    void languageModuleReady.then(() => applyLanguageCopy?.(language));
    updateProductLanguage(language);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
