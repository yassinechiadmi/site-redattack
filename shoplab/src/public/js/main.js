// ShopLab — client JS
// ── VULN : token de session exposé dans une variable JS globale ──
document.addEventListener('DOMContentLoaded', () => {
  // Autocomplete de recherche via API non authentifiée
  const searchInput = document.querySelector('.search-bar input');
  if (searchInput) {
    let timeout;
    searchInput.addEventListener('input', () => {
      clearTimeout(timeout);
      timeout = setTimeout(async () => {
        const q = searchInput.value.trim();
        if (q.length < 2) return;
        try {
          const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
          // Résultats ignorés ici (juste pour générer du trafic API)
        } catch (e) {}
      }, 300);
    });
  }

  // Flash messages auto-hide
  const alerts = document.querySelectorAll('.alert');
  alerts.forEach(a => {
    setTimeout(() => { a.style.opacity = '0'; a.style.transition = 'opacity 0.5s'; }, 4000);
  });
});
