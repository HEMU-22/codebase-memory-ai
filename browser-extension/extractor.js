// Injected ONLY when the developer clicks Capture in the popup (activeTab + scripting).
// Strictly avoids reading cookies, localStorage, sessionStorage, input values, or personal data.
(function () {
  window.__cmaiExtractDesignSpec = function (excludeSelector) {
    const excluded = new Set();
    if (excludeSelector && excludeSelector.trim()) {
      try {
        document.querySelectorAll(excludeSelector.trim()).forEach((el) => excluded.add(el));
      } catch (_err) {
        // Ignore invalid selector cleanly
      }
    }

    function isExcluded(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        if (excluded.has(cur)) return true;
        cur = cur.parentElement;
      }
      return false;
    }

    // 1. Technology fingerprint (DOM & loaded script names only; no external lookups)
    const detected = [];
    const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) =>
      (s.getAttribute('src') || '').toLowerCase()
    );
    const htmlClasses = Array.from(document.querySelectorAll('[class]'))
      .slice(0, 120)
      .map((el) => (typeof el.className === 'string' ? el.className : ''))
      .join(' ');

    if (document.getElementById('__next') || scripts.some((s) => s.includes('_next/'))) {
      detected.push({ name: 'Next.js', confidence: 0.9, signals: ['__next root or _next/ script path'] });
    }
    if (document.querySelector('[data-reactroot]') || scripts.some((s) => s.includes('react'))) {
      detected.push({ name: 'React', confidence: 0.85, signals: ['data-reactroot or react script name'] });
    }
    if (document.querySelector('[data-v-app]') || scripts.some((s) => s.includes('vue'))) {
      detected.push({ name: 'Vue', confidence: 0.85, signals: ['data-v-app or vue script name'] });
    }
    if (/\b(flex|grid|px-\d|py-\d|rounded-|bg-|text-)\b/.test(htmlClasses)) {
      detected.push({ name: 'Tailwind CSS', confidence: 0.75, signals: ['Utility class patterns in DOM'] });
    }
    if (/\b(container|row|col-md-|btn-primary)\b/.test(htmlClasses)) {
      detected.push({ name: 'Bootstrap', confidence: 0.65, signals: ['Bootstrap grid/button class patterns'] });
    }
    if (scripts.some((s) => s.includes('framer') || s.includes('gsap') || s.includes('lottie'))) {
      detected.push({ name: 'Animation Library', confidence: 0.7, signals: ['Script filename match (framer/gsap/lottie)'] });
    }

    // 2. Structure: landmarks & simplified DOM tree (no text content, no input values)
    const landmarkTags = ['header', 'nav', 'main', 'aside', 'footer', 'section'];
    const landmarks = [];
    landmarkTags.forEach((tag) => {
      if (document.querySelector(tag)) landmarks.push(tag);
    });

    const tagCounts = {};
    const sampleElements = Array.from(document.querySelectorAll('body *')).slice(0, 220);
    sampleElements.forEach((el) => {
      if (isExcluded(el)) return;
      const t = el.tagName.toLowerCase();
      if (['script', 'style', 'noscript', 'meta', 'link', 'input', 'textarea'].includes(t)) return;
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    });
    const repeatedPatterns = Object.entries(tagCounts)
      .filter(([, count]) => count >= 4)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));

    function simplifyNode(el, depth) {
      if (!el || depth > 3 || isExcluded(el)) return null;
      const tag = el.tagName.toLowerCase();
      if (['script', 'style', 'noscript', 'input', 'textarea'].includes(tag)) return null;
      const children = Array.from(el.children)
        .slice(0, 6)
        .map((ch) => simplifyNode(ch, depth + 1))
        .filter(Boolean);
      return { tag, role: el.getAttribute('role') || undefined, children };
    }

    // 3. Design tokens from computed styles (never collects form values)
    const colors = new Set();
    const fonts = new Set();
    const fontSizes = new Set();
    const lineHeights = new Set();
    const radii = new Set();
    const shadows = new Set();
    const spacing = new Set();
    let usesFlex = false;
    let usesGrid = false;
    const transitions = new Set();

    const styleTargets = [document.body, ...sampleElements.slice(0, 80)];
    styleTargets.forEach((el) => {
      if (!el || isExcluded(el)) return;
      const cs = window.getComputedStyle(el);
      if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') colors.add(cs.backgroundColor);
      if (cs.color) colors.add(cs.color);
      if (cs.fontFamily) fonts.add(cs.fontFamily.split(',')[0].replace(/['"]/g, '').trim());
      if (cs.fontSize) fontSizes.add(cs.fontSize);
      if (cs.lineHeight && cs.lineHeight !== 'normal') lineHeights.add(cs.lineHeight);
      if (cs.borderRadius && cs.borderRadius !== '0px') radii.add(cs.borderRadius);
      if (cs.boxShadow && cs.boxShadow !== 'none') shadows.add(cs.boxShadow.slice(0, 80));
      if (cs.padding && cs.padding !== '0px') spacing.add(cs.padding);
      if (cs.display === 'flex' || cs.display === 'inline-flex') usesFlex = true;
      if (cs.display === 'grid' || cs.display === 'inline-grid') usesGrid = true;
      if (cs.transitionDuration && cs.transitionDuration !== '0s') {
        transitions.add(`${cs.transitionProperty} ${cs.transitionDuration} ${cs.transitionTimingFunction}`);
      }
    });

    // 4. Responsive breakpoints & motion keyframes from accessible stylesheets
    const breakpoints = new Set();
    const keyframes = new Set();
    let inaccessibleStylesheets = 0;

    Array.from(document.styleSheets || []).forEach((sheet) => {
      try {
        const rules = sheet.cssRules || [];
        Array.from(rules).slice(0, 200).forEach((rule) => {
          if (rule.type === 4 && rule.conditionText) {
            breakpoints.add(rule.conditionText.slice(0, 80));
          }
          if (rule.type === 7 && rule.name) {
            keyframes.add(rule.name);
          }
        });
      } catch (_crossOrigin) {
        inaccessibleStylesheets += 1;
      }
    });

    // Heuristic warning for pages behind authentication (checks only presence of password input)
    const behindLogin = Boolean(document.querySelector('input[type="password"]'));

    return {
      schema_version: '1.0',
      page: {
        title: (document.title || 'Captured Page').slice(0, 120),
        origin: window.location.origin,
      },
      privacy: {
        behind_login: behindLogin,
        cookies_stripped: true,
        input_values_stripped: true,
        excluded_selector: excludeSelector || null,
      },
      technology: {
        detected,
      },
      structure: {
        landmarks,
        repeated_patterns: repeatedPatterns,
        simplified_dom: simplifyNode(document.body, 0),
        simplified_dom_depth: 3,
      },
      tokens: {
        colors: Array.from(colors).slice(0, 16),
        fonts: Array.from(fonts).slice(0, 8),
        font_sizes: Array.from(fontSizes).slice(0, 12),
        line_heights: Array.from(lineHeights).slice(0, 10),
        border_radii: Array.from(radii).slice(0, 10),
        shadows: Array.from(shadows).slice(0, 8),
        spacing: Array.from(spacing).slice(0, 12),
      },
      layout: {
        uses_flexbox: usesFlex,
        uses_grid: usesGrid,
        container_widths: [window.innerWidth + 'px'],
      },
      motion: {
        transitions: Array.from(transitions).slice(0, 12),
        keyframes: Array.from(keyframes).slice(0, 12),
      },
      responsive: {
        breakpoints: Array.from(breakpoints).slice(0, 12),
        inaccessible_stylesheets: inaccessibleStylesheets,
      },
    };
  };
})();
