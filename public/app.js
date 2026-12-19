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
      .map((t) => {
        const roster = t.playing_roster || t.players || [];
        const squadHtml =
          roster.length === 0
            ? '<div class="squad-cap-note" style="font-style:italic;">No playing roster members enlisted yet.</div>'
            : `<div class="squad-list">
                ${roster
                  .map((p, idx) => {
                    const isMarquee = p.role === 'marquee';
                    const isManager = p.role === 'manager';
                    const badge = isMarquee
                      ? `<span title="Marquee Player (*) · Star Athlete" style="display:inline-flex; align-items:center; gap:0.2rem; color:var(--gold-bright);">${STAR_SVG}<span class="marquee-asterisk">*</span></span>`
                      : isManager
                      ? `<span title="Team Manager · Eligible Player" style="display:inline-flex; align-items:center; gap:0.2rem; color:var(--thunder);">${MANAGER_SVG}</span>`
                      : '';
                    return `
                      <div class="squad-player-pill ${isMarquee ? 'is-marquee' : ''}">
                        <span class="team-inline">
                          <span class="group-seed">#${idx + 1}</span>
                          <span>${escapeHtml(p.name)}</span>
                        </span>
                        ${badge}
                      </div>
                    `;
                  })
                  .join('')}
              </div>`;

        return `
          <article class="tablet team-squad-card">
            <div class="team-squad-header">
              <span class="team-inline">
                ${renderTeamLogoHtml(t.name, t.logo_url, true)}
                <h3 class="team-squad-title">${escapeHtml(t.name)}</h3>
              </span>
              <span class="sport-badge">${roster.length} / 14 Playing</span>
            </div>
            ${renderTeamLeadershipHtml(t)}
            <div>
              <div class="role-label" style="margin-bottom:0.45rem;">Playing Roster (Manager + Marquee * + 12 Squad · Owner Excluded)</div>
              ${squadHtml}
            </div>
          </article>
        `;
      })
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
      renderFixturesSection(data);
      renderMatches(data.matches);
      renderTeams(data.teams || []);

      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      refreshStatusEl.textContent = `Live Pantheon Feed · Synced ${nowTime}`;
    } catch {
      refreshStatusEl.textContent = 'Connection interrupted · Retrying...';
    }
  }

  fetchAndRender();
  setInterval(fetchAndRender, 15000);
})();
