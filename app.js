(function () {
  'use strict';

  // ===== DOM refs =====
  const mapEl = document.getElementById('map');
  const loadingOverlay = document.getElementById('loading-overlay');
  const searchInput = document.getElementById('search-input');
  const filterCounty = document.getElementById('filter-county');
  const filterLevel = document.getElementById('filter-level');
  const filterStatus = document.getElementById('filter-status');
  const resetBtn = document.getElementById('reset-filters');
  const statTotal = document.getElementById('stat-total');
  const statCounties = document.getElementById('stat-counties');
  const statPrimary = document.getElementById('stat-primary');
  const statSecondary = document.getElementById('stat-secondary');
  const sidebar = document.getElementById('sidebar');
  const sidebarToggle = document.getElementById('sidebar-toggle');
  const sidebarClose = document.getElementById('sidebar-close');

  // ===== Map setup =====
  const map = L.map(mapEl, {
    center: [0.5, 37.8],
    zoom: 7,
    zoomControl: true,
    preferCanvas: true
  });

  // Dark tile layer (CartoDB Dark Matter)
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 19
  }).addTo(map);

  // Marker cluster group
  const clusterGroup = L.markerClusterGroup({
    maxClusterRadius: 50,
    spiderfyOnMaxZoom: true,
    showCoverageOnHover: false,
    chunkedLoading: true,
    chunkInterval: 100,
    chunkDelay: 10
  });
  map.addLayer(clusterGroup);

  // ===== Helpers =====
  // Normalise county name to Title Case (data has mixed UPPER/Title case)
  function normalizeCounty(name) {
    if (!name || !name.trim()) return '';
    return name.trim().replace(/\w\S*/g, function (t) {
      return t.charAt(0).toUpperCase() + t.substring(1).toLowerCase();
    });
  }

  function getColor(level) {
    if (!level) return '#34d399';
    const l = level.toLowerCase();
    if (l.includes('primary')) return '#4a9eff';
    if (l.includes('secondary')) return '#ff8c42';
    return '#34d399';
  }

  function getBadgeClass(level) {
    if (!level) return 'other-badge';
    const l = level.toLowerCase();
    if (l.includes('primary')) return 'primary-badge';
    if (l.includes('secondary')) return 'secondary-badge';
    return 'other-badge';
  }

  function createIcon(color) {
    return L.divIcon({
      className: 'custom-marker',
      html: '<svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="' + color + '" stroke="#0f1117" stroke-width="1.5" opacity="0.9"/></svg>',
      iconSize: [12, 12],
      iconAnchor: [6, 6],
      popupAnchor: [0, -8]
    });
  }

  function popupHTML(p) {
    var county = normalizeCounty(p.County);
    return '<div class="popup-content">' +
      '<h3>' + (p.SCHOOL_NAM || 'Unknown') + '</h3>' +
      '<div class="popup-row"><span class="label">Level</span><span class="value"><span class="badge ' + getBadgeClass(p.LEVEL) + '">' + (p.LEVEL || '—') + '</span></span></div>' +
      '<div class="popup-row"><span class="label">Status</span><span class="value">' + (p.Status || '—') + '</span></div>' +
      '<div class="popup-row"><span class="label">County</span><span class="value">' + (county || '—') + '</span></div>' +
      '<div class="popup-row"><span class="label">Sub-County</span><span class="value">' + (p.SUB_COUNTY || '—') + '</span></div>' +
      '<div class="popup-row"><span class="label">Ward</span><span class="value">' + (p.Ward || '—') + '</span></div>' +
      '<div class="popup-row"><span class="label">Zone</span><span class="value">' + (p.ZONE || '—') + '</span></div>' +
    '</div>';
  }

  function formatNum(n) {
    return n.toLocaleString('en-KE');
  }

  // ===== State =====
  var allFeatures = [];

  // ===== Data loading =====
  fetch('schools.json')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      allFeatures = data.features || [];
      // Pre-normalise county names in-place for consistent filtering
      allFeatures.forEach(function (f) {
        f.properties._countyNorm = normalizeCounty(f.properties.County);
      });
      buildUI();
      renderMarkers(allFeatures);
      hideLoading();
    })
    .catch(function (err) {
      console.error('Failed to load schools data:', err);
      loadingOverlay.querySelector('p').textContent = 'Failed to load data.';
    });

  function hideLoading() {
    loadingOverlay.classList.add('hidden');
    setTimeout(function () { loadingOverlay.style.display = 'none'; }, 600);
  }

  // ===== Build dropdowns =====
  function buildUI() {
    var counties = new Set();
    var levels = new Set();
    var statuses = new Set();

    allFeatures.forEach(function (f) {
      var p = f.properties;
      if (p._countyNorm) counties.add(p._countyNorm);
      if (p.LEVEL) levels.add(p.LEVEL);
      if (p.Status) statuses.add(p.Status);
    });

    populateSelect(filterCounty, Array.from(counties).sort(), 'All Counties');
    populateSelect(filterLevel, Array.from(levels).sort(), 'All Levels');
    populateSelect(filterStatus, Array.from(statuses).sort(), 'All Statuses');
  }

  function populateSelect(sel, items, defaultLabel) {
    // Clear all options and rebuild from scratch
    while (sel.firstChild) sel.removeChild(sel.firstChild);

    var defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = defaultLabel;
    sel.appendChild(defOpt);

    items.forEach(function (item) {
      var opt = document.createElement('option');
      opt.value = item;
      opt.textContent = item;
      sel.appendChild(opt);
    });
  }

  // ===== Rendering =====
  function renderMarkers(features) {
    clusterGroup.clearLayers();

    var batch = [];
    features.forEach(function (f) {
      var p = f.properties;
      var lat = p.Y_Coord;
      var lng = p.X_Coord;
      if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return;

      var color = getColor(p.LEVEL);
      var marker = L.marker([lat, lng], { icon: createIcon(color) });
      marker.bindPopup(popupHTML(p), { maxWidth: 280 });
      batch.push(marker);
    });

    clusterGroup.addLayers(batch);
    updateStats(features);
  }

  // ===== Stats =====
  function updateStats(features) {
    var counties = new Set();
    var primary = 0;
    var secondary = 0;

    features.forEach(function (f) {
      var p = f.properties;
      if (p._countyNorm) counties.add(p._countyNorm);
      var l = (p.LEVEL || '').toLowerCase();
      if (l.includes('primary')) primary++;
      else if (l.includes('secondary')) secondary++;
    });

    statTotal.textContent = formatNum(features.length);
    statCounties.textContent = formatNum(counties.size);
    statPrimary.textContent = formatNum(primary);
    statSecondary.textContent = formatNum(secondary);
  }

  // ===== Filtering =====
  function applyFilters() {
    var query = searchInput.value.trim().toLowerCase();
    var county = filterCounty.value;
    var level = filterLevel.value;
    var status = filterStatus.value;

    var filtered = allFeatures.filter(function (f) {
      var p = f.properties;
      if (county && p._countyNorm !== county) return false;
      if (level && p.LEVEL !== level) return false;
      if (status && p.Status !== status) return false;
      if (query && !(p.SCHOOL_NAM || '').toLowerCase().includes(query)) return false;
      return true;
    });

    renderMarkers(filtered);
  }

  // Debounced search
  var searchTimer;
  searchInput.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, 250);
  });

  filterCounty.addEventListener('change', applyFilters);
  filterLevel.addEventListener('change', applyFilters);
  filterStatus.addEventListener('change', applyFilters);

  resetBtn.addEventListener('click', function () {
    searchInput.value = '';
    filterCounty.value = '';
    filterLevel.value = '';
    filterStatus.value = '';
    renderMarkers(allFeatures);
  });

  // ===== Sidebar toggle (mobile) =====
  sidebarToggle.addEventListener('click', function () {
    sidebar.classList.add('open');
  });
  sidebarClose.addEventListener('click', function () {
    sidebar.classList.remove('open');
  });

  // Close sidebar when clicking outside on mobile
  mapEl.addEventListener('click', function () {
    if (window.innerWidth <= 768) {
      sidebar.classList.remove('open');
    }
  });

})();
