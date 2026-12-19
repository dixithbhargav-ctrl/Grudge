'use strict';

(function () {
  const {
    SPORTS,
    getSportLabel,
    getSportIconSvg,
    escapeHtml,
    formatDateTime,
    renderTeamLogoHtml,
    renderTeamLeadershipHtml,
    renderTeamSquadCardBodyHtml,
    bindStandingsTeamClicks,
    renderBadmintonTieDetailsHtml,
    renderSportDataDetailsHtml,
    renderStandingsTableHtml,
    renderSportTabsHtml,
    renderGroupsAndFixturesPublicHtml,
    SWORDS_SVG,
    MANAGER_SVG,
    STAR_SVG,
  } = window.OlympusCommon;

  const subtitleEl = document.getElementById('hero-subtitle');
  const refreshStatusEl = document.getElementById('refresh-status');
  const announcementSportTabsEl = document.getElementById('announcement-sport-tabs');
  const announcementsListEl = document.getElementById('announcements-list');
  const standingsContainerEl = document.getElementById('standings-container');
  const fixtureSportTabsEl = document.getElementById('fixture-sport-tabs');
  const fixturesContainerEl = document.getElementById('fixtures-container');
  const matchesContainerEl = document.getElementById('matches-container');
  const teamsContainerEl = document.getElementById('teams-container');

  let activeAnnouncementSport = SPORTS[0].id;
  let activeFixtureSport = SPORTS[0].id;
  let latestData = null;

  function createAnnouncementCard(item) {
    const card = document.createElement('article');
    card.className = 'tablet announcement-card';
    card.dataset.announcementId = String(item.id);
    card.dataset.videoUrl = item.video_url || '';

    const meta = document.createElement('div');
    meta.className = 'announcement-meta';

    const leftMeta = document.createElement('span');
    leftMeta.style.display = 'inline-flex';
    leftMeta.style.alignItems = 'center';
    leftMeta.style.gap = '0.5rem';

    const authorSpan = document.createElement('span');
    authorSpan.className = 'announcement-author';
    authorSpan.textContent = item.author;

    const sportBadge = document.createElement('span');
    sportBadge.className = 'sport-badge';
    sportBadge.innerHTML = `${getSportIconSvg(item.sport)}<span>${escapeHtml(getSportLabel(item.sport))}</span>`;

    leftMeta.appendChild(authorSpan);
    leftMeta.appendChild(sportBadge);

    const dateSpan = document.createElement('span');
    dateSpan.className = 'announcement-date';
    dateSpan.textContent = formatDateTime(item.created_at);

    meta.appendChild(leftMeta);
    meta.appendChild(dateSpan);
    card.appendChild(meta);

    if (item.text) {
      const p = document.createElement('p');
      p.className = 'announcement-text';
      p.textContent = item.text;
      card.appendChild(p);
    }

    if (item.video_url) {
      const wrap = document.createElement('div');
      wrap.className = 'announcement-video-wrap';
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = item.video_url;
      wrap.appendChild(video);
      card.appendChild(wrap);
    }

    return card;
  }

  function isVideoActive(card) {
    const video = card.querySelector('video');
    if (!video) return false;
    return !video.paused && !video.ended;
  }

  function updateAnnouncementCardInPlace(card, item) {
    const authorSpan = card.querySelector('.announcement-author');
    if (authorSpan && authorSpan.textContent !== item.author) {
      authorSpan.textContent = item.author;
    }

    const sportBadge = card.querySelector('.sport-badge');
    const sportHtml = `${getSportIconSvg(item.sport)}<span>${escapeHtml(getSportLabel(item.sport))}</span>`;
    if (sportBadge && sportBadge.dataset.sport !== item.sport) {
      sportBadge.dataset.sport = item.sport;
      sportBadge.innerHTML = sportHtml;
    }

    const dateSpan = card.querySelector('.announcement-date');
    const formattedDate = formatDateTime(item.created_at);
    if (dateSpan && dateSpan.textContent !== formattedDate) {
      dateSpan.textContent = formattedDate;
    }

    let textEl = card.querySelector('.announcement-text');
    if (item.text) {
      if (!textEl) {
        textEl = document.createElement('p');
        textEl.className = 'announcement-text';
        const videoWrap = card.querySelector('.announcement-video-wrap');
        if (videoWrap) card.insertBefore(textEl, videoWrap);
        else card.appendChild(textEl);
      }
      if (textEl.textContent !== item.text) {
        textEl.textContent = item.text;
      }
    } else if (textEl) {
      textEl.remove();
    }

    const prevVideoUrl = card.dataset.videoUrl || '';
    const nextVideoUrl = item.video_url || '';

    // Never replace or remove a video element that is currently playing
    if (prevVideoUrl === nextVideoUrl || isVideoActive(card)) {
      return;
    }

    card.dataset.videoUrl = nextVideoUrl;
    const existingWrap = card.querySelector('.announcement-video-wrap');
    if (existingWrap) existingWrap.remove();

    if (nextVideoUrl) {
      const wrap = document.createElement('div');
      wrap.className = 'announcement-video-wrap';
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = nextVideoUrl;
      wrap.appendChild(video);
      card.appendChild(wrap);
    }
  }

  function renderAnnouncementTabs(allAnnouncements, sports) {
    const counts = {};
    for (const s of sports) counts[s.id] = 0;
    for (const a of allAnnouncements) {
      counts[a.sport] = (counts[a.sport] || 0) + 1;
    }
    announcementSportTabsEl.innerHTML = renderSportTabsHtml(sports, activeAnnouncementSport, counts);
    announcementSportTabsEl.querySelectorAll('[data-sport-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeAnnouncementSport = btn.dataset.sportTab;
        if (latestData) {
          renderAnnouncementTabs(latestData.announcements || [], latestData.sports || SPORTS);
          renderAnnouncements(latestData.announcements || []);
        }
      });
    });
  }

  function renderAnnouncements(allAnnouncements) {
    const filtered = (allAnnouncements || []).filter((a) => a.sport === activeAnnouncementSport);

    if (filtered.length === 0) {
      const activePlaying = Array.from(announcementsListEl.querySelectorAll('.announcement-card')).some(
        isVideoActive
      );
      if (activePlaying) return;
      announcementsListEl.innerHTML = `<div class="tablet empty-state">No decrees for ${escapeHtml(
        getSportLabel(activeAnnouncementSport)
      )} yet.</div>`;
      return;
    }

    const emptyEl = announcementsListEl.querySelector('.empty-state');
    if (emptyEl) emptyEl.remove();

    const existingMap = new Map();
    for (const el of announcementsListEl.querySelectorAll('.announcement-card[data-announcement-id]')) {
      existingMap.set(el.dataset.announcementId, el);
    }

    const nextIds = new Set(filtered.map((a) => String(a.id)));

    for (const [id, el] of existingMap.entries()) {
      if (!nextIds.has(id) && !isVideoActive(el)) {
        el.remove();
        existingMap.delete(id);
      }
    }

    let anchor = null;
    for (const item of filtered) {
      const id = String(item.id);
      let card = existingMap.get(id);
      if (card) {
        updateAnnouncementCardInPlace(card, item);
      } else {
        card = createAnnouncementCard(item);
        if (anchor && anchor.nextSibling) {
          announcementsListEl.insertBefore(card, anchor.nextSibling);
        } else if (!anchor) {
          announcementsListEl.prepend(card);
        } else {
          announcementsListEl.appendChild(card);
        }
      }
      anchor = card;
    }
  }

  function renderFixturesSection(data) {
    const sports = data.sports || SPORTS;
    const allFixtures = data.fixtures || [];
    const groups = data.groups || {};

    const counts = {};
    for (const s of sports) counts[s.id] = 0;
    for (const f of allFixtures) {
      counts[f.sport] = (counts[f.sport] || 0) + 1;
    }

    fixtureSportTabsEl.innerHTML = renderSportTabsHtml(sports, activeFixtureSport, counts);
    fixtureSportTabsEl.querySelectorAll('[data-sport-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFixtureSport = btn.dataset.sportTab;
        renderFixturesSection(latestData);
      });
    });

    const sportFixtures = allFixtures.filter((f) => f.sport === activeFixtureSport);
    const sportGroups = groups[activeFixtureSport] || { A: [], B: [] };
    fixturesContainerEl.innerHTML = renderGroupsAndFixturesPublicHtml(sportGroups, sportFixtures);
  }

  function renderMatches(matches) {
    if (!matches || matches.length === 0) {
      matchesContainerEl.innerHTML =
        '<div class="tablet empty-state">No battles have been scheduled yet.</div>';
      return;
    }

    const cardsHtml = matches
      .map((m) => {
        const isCompleted = m.status === 'completed';
        const hasScores = m.score_a !== null && m.score_a !== undefined && m.score_b !== null && m.score_b !== undefined;
        const scoreA = m.score_a;
        const scoreB = m.score_b;
        const aWon =
          isCompleted &&
          ((hasScores && scoreA > scoreB) || (m.winner_team_id && m.winner_team_id === m.team_a_id));
        const bWon =
          isCompleted &&
          ((hasScores && scoreB > scoreA) || (m.winner_team_id && m.winner_team_id === m.team_b_id));
        const isDraw = isCompleted && !aWon && !bWon;

        const timeText = m.match_time ? formatDateTime(m.match_time) : '';
        const sportBadge = m.sport
          ? `<span class="sport-badge">${getSportIconSvg(m.sport)}<span>${escapeHtml(getSportLabel(m.sport))}</span></span>`
          : '';
        const statusLabel = isCompleted ? 'Completed' : 'Upcoming';
        const statusClass = isCompleted ? 'status-pill--completed' : 'status-pill--upcoming';
        const cardClass = isCompleted ? 'match-card--completed' : 'match-card--upcoming';

        return `
          <article class="tablet match-card ${cardClass}">
            <div class="match-card-top">
              <span style="display:inline-flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                <span class="status-pill ${statusClass}">${statusLabel}</span>
                ${sportBadge}
              </span>
              ${timeText ? `<span>${escapeHtml(timeText)}</span>` : '<span></span>'}
            </div>
            <div class="match-versus-row">
              <div class="match-team match-team--left ${aWon ? 'match-team--winner' : ''}">
                <span class="team-inline team-inline--right">
                  ${renderTeamLogoHtml(m.team_a_name, m.team_a_logo_url)}
                  <span class="match-team-name">${escapeHtml(m.team_a_name)}</span>
                </span>
                ${isCompleted && hasScores ? `<span class="match-score">${scoreA}</span>` : ''}
              </div>
              <div class="match-center-emblem">
                <div class="match-center-medallion">
                  ${isCompleted ? SWORDS_SVG : '<span class="match-vs-badge">VS</span>'}
                </div>
                ${isCompleted && isDraw ? '<span class="match-draw-label">Draw</span>' : ''}
              </div>
              <div class="match-team match-team--right ${bWon ? 'match-team--winner' : ''}">
                <span class="team-inline">
                  ${renderTeamLogoHtml(m.team_b_name, m.team_b_logo_url)}
                  <span class="match-team-name">${escapeHtml(m.team_b_name)}</span>
                </span>
                ${isCompleted && hasScores ? `<span class="match-score">${scoreB}</span>` : ''}
              </div>
            </div>
            ${renderSportDataDetailsHtml(m)}
          </article>
        `;
      })
      .join('');

    matchesContainerEl.innerHTML = `<div class="matches-grid">${cardsHtml}</div>`;
  }

  function renderTeams(teams) {
    if (!teams || teams.length === 0) {
      teamsContainerEl.innerHTML =
        '<div class="tablet empty-state">No houses or squads have enlisted yet.</div>';
      return;
    }

    const cardsHtml = teams
      .map((t) => `<article class="tablet team-squad-card">${renderTeamSquadCardBodyHtml(t)}</article>`)
      .join('');

    teamsContainerEl.innerHTML = `<div class="teams-squad-grid">${cardsHtml}</div>`;
  }

  async function fetchAndRender() {
    try {
      const res = await fetch('/api/public', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load tournament data');
      const data = await res.json();
      latestData = data;

      if (data.subtitle) {
        subtitleEl.textContent = data.subtitle;
      }

      renderAnnouncementTabs(data.announcements || [], data.sports || SPORTS);
      renderAnnouncements(data.announcements || []);
      standingsContainerEl.innerHTML = renderStandingsTableHtml(data.standings);
      bindStandingsTeamClicks(standingsContainerEl, () => (latestData && latestData.teams) || []);
      renderFixturesSection(data);
      renderMatches(data.matches);
      renderTeams(data.teams || []);

      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      refreshStatusEl.textContent = `Live Pantheon Feed · Synced ${nowTime}`;
    } catch {
      refreshStatusEl.textContent = 'Connection interrupted · Retrying...';
    }
  }

  // ==========================================================================
  // WHEEL OF FATE (PUBLIC VIEW ONLY — 7 GAMES, REMOVE ON SELECT, RESET BUTTON)
  // ==========================================================================
  const wheelBtnEl = document.getElementById('olympus-wheel-btn');
  const wheelSvgEl = document.getElementById('olympus-wheel-svg');
  const wheelHubTextEl = document.getElementById('wheel-hub-text');
  const wheelRemainingBadgeEl = document.getElementById('wheel-remaining-badge');
  const wheelResetBtnEl = document.getElementById('wheel-reset-btn');
  const wheelResultBoxEl = document.getElementById('wheel-result-box');
  const wheelDrawnListEl = document.getElementById('wheel-drawn-list');

  const WHEEL_PALETTE = [
    '#141f42',
    '#4d1219',
    '#112c4d',
    '#382811',
    '#1a254d',
    '#5e161d',
    '#153459',
  ];

  let wheelRemaining = [...SPORTS];
  let wheelDrawn = [];
  let wheelSpinning = false;
  let wheelRotation = 0;

  function polarToCartesian(radius, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: radius * Math.cos(rad),
      y: radius * Math.sin(rad),
    };
  }

  function renderWheelSvg() {
    if (!wheelSvgEl) return;
    const n = wheelRemaining.length;
    const radius = 158;

    if (n === 0) {
      wheelSvgEl.innerHTML = `
        <circle cx="0" cy="0" r="${radius}" fill="#0a0e1d" stroke="#d4af37" stroke-width="3" />
        <text x="0" y="-4" text-anchor="middle" fill="#f5d76e" font-family="Cinzel, serif" font-size="13" font-weight="700">ALL 7 DRAWN</text>
        <text x="0" y="16" text-anchor="middle" fill="#b8b2a4" font-family="Inter, sans-serif" font-size="10">Click Reset Wheel</text>
      `;
      wheelBtnEl.disabled = true;
      wheelHubTextEl.textContent = 'DONE';
      return;
    }

    wheelBtnEl.disabled = false;
    wheelHubTextEl.textContent = wheelSpinning ? '...' : 'SPIN';

    if (n === 1) {
      const only = wheelRemaining[0];
      wheelSvgEl.innerHTML = `
        <circle cx="0" cy="0" r="${radius}" fill="${WHEEL_PALETTE[0]}" stroke="#d4af37" stroke-width="3" />
        <circle cx="0" cy="0" r="${radius - 8}" fill="none" stroke="rgba(245,215,110,0.3)" stroke-width="1" />
        <text x="0" y="-58" text-anchor="middle" fill="#f3efe6" font-family="Cinzel, serif" font-size="15" font-weight="700">${escapeHtml(
          only.label
        )}</text>
      `;
      return;
    }

    const sliceDeg = 360 / n;
    const slicesMarkup = wheelRemaining
      .map((sport, i) => {
        const startDeg = i * sliceDeg;
        const endDeg = (i + 1) * sliceDeg;
        const midDeg = startDeg + sliceDeg / 2;
        const p1 = polarToCartesian(radius, startDeg);
        const p2 = polarToCartesian(radius, endDeg);
        const largeArc = sliceDeg > 180 ? 1 : 0;
        const fill = WHEEL_PALETTE[i % WHEEL_PALETTE.length];
        const pathData = `M 0 0 L ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x.toFixed(
          2
        )} ${p2.y.toFixed(2)} Z`;

        const textRadius = radius * 0.64;
        const labelPos = polarToCartesian(textRadius, midDeg);
        const textRotate = midDeg - 90;

        return `
          <path d="${pathData}" fill="${fill}" stroke="#d4af37" stroke-width="2" />
          <text
            x="${labelPos.x.toFixed(2)}"
            y="${labelPos.y.toFixed(2)}"
            fill="#f5efe2"
            font-family="Cinzel, serif"
            font-size="${n >= 6 ? '11' : '12.5'}"
            font-weight="700"
            text-anchor="middle"
            dominant-baseline="central"
            transform="rotate(${textRotate.toFixed(2)} ${labelPos.x.toFixed(2)} ${labelPos.y.toFixed(2)})"
          >${escapeHtml(sport.label)}</text>
        `;
      })
      .join('');

    // Decorative outer gold ring & studs
    const studs = Array.from({ length: 14 }, (_, idx) => {
      const pt = polarToCartesian(radius - 5, idx * (360 / 14));
      return `<circle cx="${pt.x.toFixed(2)}" cy="${pt.y.toFixed(2)}" r="2.2" fill="#f5d76e" opacity="0.85" />`;
    }).join('');

    wheelSvgEl.innerHTML = `
      ${slicesMarkup}
      <circle cx="0" cy="0" r="${radius}" fill="none" stroke="#f5d76e" stroke-width="3.5" />
      ${studs}
    `;
  }

  function renderWheelStatus() {
    if (!wheelRemainingBadgeEl || !wheelDrawnListEl) return;
    wheelRemainingBadgeEl.textContent = `${wheelRemaining.length} / ${SPORTS.length} Games Remaining`;

    if (wheelDrawn.length === 0) {
      wheelDrawnListEl.innerHTML =
        '<span class="squad-cap-note" style="font-style:italic;">No games drawn yet.</span>';
      return;
    }

    wheelDrawnListEl.innerHTML = wheelDrawn
      .map(
        (s, idx) => `
          <span class="wheel-drawn-chip">
            <span class="group-seed">#${idx + 1}</span>
            ${getSportIconSvg(s.id)}
            <span>${escapeHtml(s.label)}</span>
          </span>
        `
      )
      .join('');
  }

  function spinWheel() {
    if (wheelSpinning || wheelRemaining.length === 0 || !wheelSvgEl) return;

    wheelSpinning = true;
    wheelHubTextEl.textContent = '...';
    const n = wheelRemaining.length;
    const chosenIndex = Math.floor(Math.random() * n);
    const chosenSport = wheelRemaining[chosenIndex];

    const sliceDeg = 360 / n;
    const centerDeg = (chosenIndex + 0.5) * sliceDeg;
    const jitter = (Math.random() - 0.5) * sliceDeg * 0.45;
    const targetMod = ((360 - centerDeg + jitter) % 360 + 360) % 360;
    const currentMod = ((wheelRotation % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;

    wheelRotation += 5 * 360 + delta;
    wheelSvgEl.classList.remove('no-transition');
    wheelSvgEl.style.transform = `rotate(${wheelRotation}deg)`;

    setTimeout(() => {
      wheelDrawn.push(chosenSport);
      wheelRemaining = wheelRemaining.filter((s) => s.id !== chosenSport.id);
      wheelSpinning = false;

      if (wheelResultBoxEl) {
        wheelResultBoxEl.classList.add('is-revealed');
        wheelResultBoxEl.innerHTML = `
          <div class="wheel-result-kicker">Drawn #${wheelDrawn.length} of ${SPORTS.length}</div>
          <div class="wheel-result-title">
            ${getSportIconSvg(chosenSport.id)}
            <span>${escapeHtml(chosenSport.label)}</span>
          </div>
          <p class="wheel-result-sub">
            ${
              wheelRemaining.length > 0
                ? `${escapeHtml(chosenSport.label)} has been removed from the wheel. Click the wheel to draw the next game.`
                : 'All 7 games have been drawn! Click Reset Wheel to spin again.'
            }
          </p>
        `;
      }

      // Snap rotation back to 0 without animation and redraw remaining slices
      wheelRotation = 0;
      wheelSvgEl.classList.add('no-transition');
      wheelSvgEl.style.transform = 'rotate(0deg)';
      renderWheelSvg();
      renderWheelStatus();
    }, 3450);
  }

  function resetWheel() {
    if (wheelSpinning || !wheelSvgEl) return;
    wheelRemaining = [...SPORTS];
    wheelDrawn = [];
    wheelRotation = 0;
    wheelSvgEl.classList.add('no-transition');
    wheelSvgEl.style.transform = 'rotate(0deg)';
    if (wheelResultBoxEl) {
      wheelResultBoxEl.classList.remove('is-revealed');
      wheelResultBoxEl.innerHTML = `
        <div class="wheel-result-kicker">Oracle of Olympus</div>
        <div class="wheel-result-title">Click the Wheel to Draw a Game</div>
        <p class="wheel-result-sub">Each spin selects 1 of the 7 sports and removes it from the wheel until reset.</p>
      `;
    }
    renderWheelSvg();
    renderWheelStatus();
  }

  if (wheelBtnEl && wheelResetBtnEl) {
    wheelBtnEl.addEventListener('click', spinWheel);
    wheelResetBtnEl.addEventListener('click', resetWheel);
    renderWheelSvg();
    renderWheelStatus();
  }

  fetchAndRender();
  setInterval(fetchAndRender, 15000);
})();
