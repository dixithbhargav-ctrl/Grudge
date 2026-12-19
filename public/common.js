'use strict';

window.OlympusCommon = (function () {
  const SPORTS = [
    { id: 'basketball', label: 'Basketball' },
    { id: 'volleyball', label: 'Volleyball' },
    { id: 'badminton', label: 'Badminton' },
    { id: 'tug-of-war', label: 'Tug of War' },
    { id: 'cricket', label: 'Cricket' },
    { id: 'football', label: 'Football' },
    { id: 'relay-4x100m', label: '4*100m Relay' },
  ];

  const STAGE_ORDER = ['group_a', 'group_b', 'quarterfinal', 'semifinal', 'final'];
  const STAGE_LABELS = {
    group_a: 'Group A',
    group_b: 'Group B',
    quarterfinal: 'Quarter-Finals',
    semifinal: 'Semi-Finals',
    final: 'Final',
  };

  const SPORT_ICONS = {
    basketball: `
      <svg class="sport-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/>
        <path d="M3.5 12h17"/>
        <path d="M12 3v18"/>
        <path d="M5.6 5.6c3.2 3.2 3.2 9.6 0 12.8"/>
        <path d="M18.4 5.6c-3.2 3.2-3.2 9.6 0 12.8"/>
      </svg>
    `,
    volleyball: `
      <svg class="sport-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/>
        <path d="M12 3c2.5 3.8 2.5 8.2 0 12"/>
        <path d="M4.2 16.5c4.2-.8 8.3-3.2 10.8-6.8"/>
        <path d="M19.8 16.5c-4.2-.8-8.3-3.2-10.8-6.8"/>
      </svg>
    `,
    badminton: `
      <svg class="sport-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M16 17a3 3 0 1 1-4.2-4.2"/>
        <path d="M11.8 12.8L4 5l3-2 7 7.8"/>
        <path d="M15.8 12.8L20 5l-3-2-3.2 5.4"/>
        <path d="M7.5 11.5l5-5"/>
      </svg>
    `,
    'tug-of-war': `
      <svg class="sport-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M2 12h20"/>
        <path d="M9 8l3 4-3 4"/>
        <path d="M15 8l-3 4 3 4"/>
        <circle cx="4" cy="12" r="1.5" fill="currentColor"/>
        <circle cx="20" cy="12" r="1.5" fill="currentColor"/>
      </svg>
    `,
    cricket: `
      <svg class="sport-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 20l3-3"/>
        <path d="M8.5 14.5L17 6l3 3-8.5 8.5z"/>
        <circle cx="6.5" cy="7.5" r="2.5"/>
        <path d="M16 19v-4M19 19v-4"/>
      </svg>
    `,
    football: `
      <svg class="sport-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/>
        <polygon points="12,8 15.8,10.8 14.4,15.2 9.6,15.2 8.2,10.8" fill="currentColor" opacity="0.35"/>
        <path d="M12 8V3M15.8 10.8l4.7-1.6M14.4 15.2l2.9 4M9.6 15.2l-2.9 4M8.2 10.8L3.5 9.2"/>
      </svg>
    `,
    'relay-4x100m': `
      <svg class="sport-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5 17l11-11a2 2 0 1 1 2.8 2.8L7.8 19.8A2 2 0 0 1 5 17z"/>
        <path d="M3 10h4M2 14h3M15 21h6"/>
      </svg>
    `,
  };

  function getSportIconSvg(sportId) {
    return SPORT_ICONS[sportId] || BOLT_SVG;
  }

  function getSportLabel(sportId) {
    const found = SPORTS.find((s) => s.id === sportId);
    return found ? found.label : sportId;
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }
    try {
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
    } catch {
      return date.toLocaleString();
    }
  }

  const BOLT_SVG = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13 2L4 14h7l-1 8 10-12h-7z"/>
    </svg>
  `;

  const LAUREL_SVG = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M5 17c-2-2.8-2.4-6.4-1-9.6 1.1 1.4 2 2.9 2.3 4.6.5-2 .3-4.1-.7-5.9 2 .8 3.5 2.4 4.1 4.4.4-1.7.1-3.5-.8-5 1.8.8 3.1 2.5 3.4 4.5.3-2 1.6-3.7 3.4-4.5-.9 1.5-1.2 3.3-.8 5 .6-2 2.1-3.6 4.1-4.4-1 1.8-1.2 3.9-.7 5.9.3-1.7 1.2-3.2 2.3-4.6 1.4 3.2 1 6.8-1 9.6-1.4 1.9-3.6 3.1-6 3.4v1.6h3v2H8v-2h3v-1.6c-2.4-.3-4.6-1.5-6-3.4z"/>
    </svg>
  `;

  const SHIELD_SVG = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 2l8 4v6c0 5.5-3.4 9.5-8 11-4.6-1.5-8-5.5-8-11V6l8-4z"/>
    </svg>
  `;

  const TROPHY_SVG = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/>
      <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>
    </svg>
  `;

  const CROWN_SVG = `
    <svg class="role-icon role-icon--owner" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"/>
    </svg>
  `;

  const MANAGER_SVG = `
    <svg class="role-icon role-icon--manager" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
      <circle cx="9" cy="7" r="4"/>
      <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
  `;

  const STAR_SVG = `
    <svg class="role-icon role-icon--star" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2l2.9 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 7.1-1.01L12 2z"/>
    </svg>
  `;

  const SWORDS_SVG = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M14.5 17.5L3 6V3h3l11.5 11.5"/>
      <path d="M13 19l6-6"/>
      <path d="M16 16l4 4"/>
      <path d="M19 21l2-2"/>
      <path d="M9.5 17.5L21 6V3h-3L6.5 14.5"/>
      <path d="M11 19l-6-6"/>
      <path d="M8 16l-4 4"/>
      <path d="M5 21l-2-2"/>
    </svg>
  `;

  function renderTeamLogoHtml(name, logoUrl, large = false) {
    const sizeClass = large ? 'team-logo--lg' : '';
    const phSizeClass = large ? 'team-logo-placeholder--lg' : '';
    if (logoUrl) {
      return `<img class="team-logo ${sizeClass}" src="${escapeHtml(logoUrl)}" alt="${escapeHtml(name)} logo" loading="lazy" />`;
    }
    const initials = (name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] || '')
      .join('')
      .toUpperCase() || '?';
    return `<span class="team-logo-placeholder ${phSizeClass}" aria-hidden="true">${escapeHtml(initials)}</span>`;
  }

  function renderRankCell(rank) {
    if (rank === 1) {
      return `<span class="rank-badge rank-badge--1" title="1st Place">${LAUREL_SVG}<span>1</span></span>`;
    }
    if (rank === 2) {
      return `<span class="rank-badge rank-badge--2" title="2nd Place">${SHIELD_SVG}<span>2</span></span>`;
    }
    if (rank === 3) {
      return `<span class="rank-badge rank-badge--3" title="3rd Place">${SHIELD_SVG}<span>3</span></span>`;
    }
    return `<span class="rank-num">${rank}</span>`;
  }

  function renderStandingsTableHtml(standings) {
    if (!standings || standings.length === 0) {
      return `<div class="tablet empty-state">No warriors have entered the arena yet.</div>`;
    }

    const rowsHtml = standings
      .map((row) => {
        const rankClass = row.rank <= 3 ? `rank-${row.rank}` : '';
        return `
          <tr class="${rankClass}">
            <td>${renderRankCell(row.rank)}</td>
            <td class="col-team">
              <button type="button" class="standings-team-btn" data-standings-team-id="${row.id}" title="View full squad for ${escapeHtml(row.name)}">
                <span class="team-inline">
                  ${renderTeamLogoHtml(row.name, row.logo_url)}
                  <span class="standings-team-name">${escapeHtml(row.name)}</span>
                </span>
                <span class="standings-view-hint">View Squad</span>
              </button>
            </td>
            <td>${row.played}</td>
            <td>${row.won}</td>
            <td>${row.drawn}</td>
            <td>${row.lost}</td>
            <td class="col-points">${row.points}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div class="table-scroll">
        <table class="standings-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th class="col-team">Team</th>
              <th>Played</th>
              <th>Won</th>
              <th>Drawn</th>
              <th>Lost</th>
              <th>Points</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderSportTabsHtml(sports, activeSportId, countMap) {
    return (sports || SPORTS)
      .map((s) => {
        const isActive = s.id === activeSportId;
        const count = countMap && typeof countMap[s.id] === 'number' ? countMap[s.id] : null;
        return `
          <button type="button" class="sport-tab-btn ${isActive ? 'is-active' : ''}" data-sport-tab="${escapeHtml(s.id)}">
            ${getSportIconSvg(s.id)}
            <span>${escapeHtml(s.label)}</span>
            ${count !== null ? `<span class="sport-count">${count}</span>` : ''}
          </button>
        `;
      })
      .join('');
  }

  function renderStageIcon(stageKey) {
    if (stageKey === 'final') return TROPHY_SVG;
    if (stageKey === 'semifinal') return SWORDS_SVG;
    return SHIELD_SVG;
  }

  function renderBadmintonTieDetailsHtml(badmintonData, teamAName, teamBName) {
    if (!badmintonData || !Array.isArray(badmintonData.rubbers)) return '';
    const targetPts = badmintonData.target_points || 15;
    const rubbersHtml = badmintonData.rubbers
      .map((r) => {
        if (!r.played) {
          return `
            <div class="badminton-rubber-item is-skipped">
              <div class="badminton-rubber-head">
                <span>${escapeHtml(r.label)}</span>
                <span class="badminton-rubber-badge">Not Played (2-0)</span>
              </div>
            </div>
          `;
        }
        const setsText = (r.sets || []).map((s) => `${s.a}-${s.b}`).join(', ');
        const winName = r.winner_side === 'a' ? teamAName || 'Team A' : teamBName || 'Team B';
        return `
          <div class="badminton-rubber-item">
            <div class="badminton-rubber-head">
              <strong>${escapeHtml(r.label)}</strong>
              <span class="badminton-rubber-badge is-won">${escapeHtml(winName)} (${r.sets_won_a}-${r.sets_won_b})</span>
            </div>
            <div class="badminton-rubber-players">
              <div><span class="badminton-team-tag">${escapeHtml(teamAName || 'Team A')}:</span> ${escapeHtml((r.players_a || []).join(' & '))}</div>
              <div><span class="badminton-team-tag">${escapeHtml(teamBName || 'Team B')}:</span> ${escapeHtml((r.players_b || []).join(' & '))}</div>
            </div>
            <div class="badminton-rubber-sets">Sets: <strong>${escapeHtml(setsText)}</strong></div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="badminton-tie-breakdown">
        <div class="badminton-tie-format">Best of 3 Rubbers · Games to ${targetPts} pts</div>
        ${rubbersHtml}
      </div>
    `;
  }

  function renderSportDataDetailsHtml(f) {
    if (!f) return '';
    if (f.sport === 'badminton' && f.badminton_data) {
      return renderBadmintonTieDetailsHtml(f.badminton_data, f.team_a_name, f.team_b_name);
    }

    const sd = f.sport_data || {};

    if (f.sport === 'football' && sd.penalties) {
      const p = sd.penalties;
      const sdNote = p.sudden_death ? ` · SD: ${p.sd_a}-${p.sd_b}` : '';
      const takers = [p.female_taker_a, p.female_taker_b].filter(Boolean).join(' / ');
      return `
        <div class="sport-detail-note">
          <div><strong>Penalties:</strong> ${p.total_a} - ${p.total_b} (5-Pen: ${p.pen5_a}-${p.pen5_b}${sdNote})</div>
          <div class="sport-detail-sub">Female 1st Penalty ✓${takers ? ` (${escapeHtml(takers)})` : ''}</div>
        </div>
      `;
    }

    if (f.sport === 'cricket' && sd.innings) {
      const inn = sd.innings;
      return `
        <div class="sport-detail-note">
          <div><strong>${escapeHtml(f.team_a_name || 'Team A')}:</strong> ${inn.runs_a}/${inn.wickets_a} (${escapeHtml(inn.overs_a)} ov)</div>
          <div><strong>${escapeHtml(f.team_b_name || 'Team B')}:</strong> ${inn.runs_b}/${inn.wickets_b} (${escapeHtml(inn.overs_b)} ov)</div>
        </div>
      `;
    }

    if ((f.sport === 'volleyball' || f.sport === 'basketball') && f.status === 'completed') {
      return `<div class="sport-detail-sub">1 Set Format</div>`;
    }

    return '';
  }

  function renderRelayFixtureCardHtml(f, stageKey) {
    const isCompleted = f.status === 'completed';
    const timePart = f.match_time ? formatDateTime(f.match_time) : '';
    const labelPart = f.match_label ? escapeHtml(f.match_label) : STAGE_LABELS[stageKey];
    const entries = (f.sport_data && Array.isArray(f.sport_data.entries)) ? [...f.sport_data.entries] : [];
    const isFinal = f.stage === 'final';

    if (isCompleted) {
      entries.sort((a, b) => (a.position || 99) - (b.position || 99));
    }

    const rowsHtml = entries.length === 0
      ? '<div class="fixture-team-row is-tbd"><span>No lanes assigned yet</span></div>'
      : entries
          .map((e, idx) => {
            const pos = e.position;
            const pts =
              isCompleted && pos === 1
                ? isFinal
                  ? '+3 pts'
                  : '+4 pts'
                : isCompleted && pos === 2
                ? '+2 pts'
                : '';
            const posLabel = pos === 1 ? '1st' : pos === 2 ? '2nd' : pos === 3 ? '3rd' : pos === 4 ? '4th' : `Lane ${idx + 1}`;
            return `
              <div class="fixture-team-row ${pos === 1 ? 'is-winner' : ''} ${!e.team_name ? 'is-tbd' : ''}">
                <span class="team-inline">
                  <span class="group-seed">${posLabel}</span>
                  ${e.team_name ? renderTeamLogoHtml(e.team_name, e.logo_url) : ''}
                  <span>${e.team_name ? escapeHtml(e.team_name) : 'TBD'}</span>
                </span>
                <span style="display:inline-flex; align-items:center; gap:0.4rem;">
                  ${e.time ? `<span class="sport-detail-sub">${escapeHtml(e.time)}</span>` : ''}
                  ${pts ? `<span class="sport-badge">${pts}</span>` : ''}
                </span>
              </div>
            `;
          })
          .join('');

    const advancers = entries.filter((e) => e.position === 1 || e.position === 2).map((e) => e.team_name).filter(Boolean);

    return `
      <div class="fixture-card ${isCompleted ? 'fixture-card--completed' : 'fixture-card--upcoming'}">
        <div class="fixture-card-meta">
          <span>${labelPart}</span>
          <span class="status-pill ${isCompleted ? 'status-pill--completed' : 'status-pill--upcoming'}">
            ${isCompleted ? 'Completed' : 'Upcoming'}
          </span>
        </div>
        ${timePart ? `<div style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(timePart)}</div>` : ''}
        ${rowsHtml}
        ${
          isCompleted && !isFinal && advancers.length > 0
            ? `<div class="fixture-advances-note">${BOLT_SVG}<span>${escapeHtml(advancers.join(' & '))} advance to Final</span></div>`
            : ''
        }
      </div>
    `;
  }

  function renderGroupsAndFixturesPublicHtml(sportGroups, sportFixtures) {
    const groupA = (sportGroups && sportGroups.A) || [];
    const groupB = (sportGroups && sportGroups.B) || [];

    const renderGroupChips = (list) => {
      if (list.length === 0) {
        return `<span style="color:var(--text-muted); font-style:italic; font-size:0.9rem;">No teams assigned yet.</span>`;
      }
      return list
        .map(
          (t, idx) => `
            <span class="group-team-chip">
              <span class="group-seed">#${idx + 1}</span>
              ${renderTeamLogoHtml(t.name, t.logo_url)}
              <span>${escapeHtml(t.name)}</span>
            </span>
          `
        )
        .join('');
    };

    const groupsHtml = `
      <div class="groups-grid">
        <div class="tablet group-panel group-panel--a">
          <h3 class="group-panel-title">
            <span class="group-title-left">${SHIELD_SVG}<span>Group A</span></span>
            <span class="sport-badge">${groupA.length} Teams</span>
          </h3>
          <div class="group-teams-list">${renderGroupChips(groupA)}</div>
        </div>
        <div class="tablet group-panel group-panel--b">
          <h3 class="group-panel-title">
            <span class="group-title-left">${BOLT_SVG}<span>Group B</span></span>
            <span class="sport-badge">${groupB.length} Teams</span>
          </h3>
          <div class="group-teams-list">${renderGroupChips(groupB)}</div>
        </div>
      </div>
    `;

    const fixtures = sportFixtures || [];
    if (fixtures.length === 0) {
      return `${groupsHtml}<div class="tablet empty-state">No fixtures scheduled for this sport yet.</div>`;
    }

    const activeStages = STAGE_ORDER.filter((st) => fixtures.some((f) => f.stage === st));
    const stagesHtml = activeStages
      .map((stageKey) => {
        const list = fixtures.filter((f) => f.stage === stageKey);
        const cards = list
          .map((f) => {
            if (f.sport === 'relay-4x100m') {
              return renderRelayFixtureCardHtml(f, stageKey);
            }
            const isCompleted = f.status === 'completed';
            const aWon = isCompleted && f.winner_team_id && f.winner_team_id === f.team_a_id;
            const bWon = isCompleted && f.winner_team_id && f.winner_team_id === f.team_b_id;
            const timePart = f.match_time ? formatDateTime(f.match_time) : '';
            const labelPart = f.match_label ? escapeHtml(f.match_label) : STAGE_LABELS[stageKey];

            return `
              <div class="fixture-card ${isCompleted ? 'fixture-card--completed' : 'fixture-card--upcoming'}">
                <div class="fixture-card-meta">
                  <span>${labelPart}</span>
                  <span class="status-pill ${isCompleted ? 'status-pill--completed' : 'status-pill--upcoming'}">
                    ${isCompleted ? 'Completed' : 'Upcoming'}
                  </span>
                </div>
                ${timePart ? `<div style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(timePart)}</div>` : ''}
                <div class="fixture-team-row ${aWon ? 'is-winner' : ''} ${!f.team_a_name ? 'is-tbd' : ''}">
                  <span class="team-inline">
                    ${f.team_a_name ? renderTeamLogoHtml(f.team_a_name, f.team_a_logo_url) : ''}
                    <span>${f.team_a_name ? escapeHtml(f.team_a_name) : 'TBD'}</span>
                  </span>
                  ${f.score_a !== null && f.score_a !== undefined ? `<span class="fixture-score-val">${f.score_a}</span>` : ''}
                </div>
                <div class="fixture-team-row ${bWon ? 'is-winner' : ''} ${!f.team_b_name ? 'is-tbd' : ''}">
                  <span class="team-inline">
                    ${f.team_b_name ? renderTeamLogoHtml(f.team_b_name, f.team_b_logo_url) : ''}
                    <span>${f.team_b_name ? escapeHtml(f.team_b_name) : 'TBD'}</span>
                  </span>
                  ${f.score_b !== null && f.score_b !== undefined ? `<span class="fixture-score-val">${f.score_b}</span>` : ''}
                </div>
                ${
                  f.winner_name && f.stage !== 'final'
                    ? `<div class="fixture-advances-note">${BOLT_SVG}<span>${escapeHtml(f.winner_name)} advances</span></div>`
                    : ''
                }
                ${renderSportDataDetailsHtml(f)}
              </div>
            `;
          })
          .join('');

        return `
          <div class="fixture-stage-col ${stageKey === 'final' ? 'fixture-stage-col--final' : ''}">
            <h4 class="fixture-stage-title">
              ${renderStageIcon(stageKey)}
              <span>${escapeHtml(STAGE_LABELS[stageKey])}</span>
            </h4>
            <div class="fixture-stage-list">${cards}</div>
          </div>
        `;
      })
      .join('');

    const finalMatch = fixtures.find((f) => f.stage === 'final' && f.status === 'completed' && f.winner_name);
    let championHtml = '';
    if (finalMatch) {
      const champLogo =
        finalMatch.winner_team_id === finalMatch.team_a_id
          ? finalMatch.team_a_logo_url
          : finalMatch.team_b_logo_url;
      championHtml = `
        <div class="champion-banner">
          <div class="champion-banner-label">${TROPHY_SVG}<span>Olympian Champion</span>${TROPHY_SVG}</div>
          <div class="champion-banner-name">
            ${LAUREL_SVG}
            ${renderTeamLogoHtml(finalMatch.winner_name, champLogo, true)}
            <span>${escapeHtml(finalMatch.winner_name)}</span>
            ${LAUREL_SVG}
          </div>
        </div>
      `;
    }

    return `${groupsHtml}<div class="fixtures-board">${stagesHtml}</div>${championHtml}`;
  }

  function renderTeamLeadershipHtml(team) {
    const ownerName = team.owner_name ? escapeHtml(team.owner_name) : 'Unassigned';
    const managerName = team.manager_name ? escapeHtml(team.manager_name) : 'Unassigned';
    const marqueeFromSquad = (team.players || []).find((p) => p.is_marquee);
    const marqueeDisplay = team.marquee_player
      ? escapeHtml(team.marquee_player)
      : marqueeFromSquad
      ? escapeHtml(marqueeFromSquad.name)
      : 'Unassigned';

    return `
      <div class="team-hierarchy">
        <div class="team-owner-box">
          <div class="role-label role-label--owner">
            ${CROWN_SVG}
            <span>Team Owner</span>
            <span class="owner-nonplaying-tag">Non-Playing</span>
          </div>
          <div class="role-value">${ownerName}</div>
        </div>
        <div class="team-ops-grid">
          <div class="team-ops-box">
            <div class="role-label">
              ${MANAGER_SVG}
              <span>Team Manager</span>
            </div>
            <div class="role-value">${managerName}</div>
          </div>
          <div class="team-ops-box team-ops-box--marquee">
            <div class="role-label role-label--marquee">
              ${STAR_SVG}
              <span>Marquee Player (*) · Star Athlete</span>
            </div>
            <div class="role-value">${marqueeDisplay}${team.marquee_player || marqueeFromSquad ? ' <span class="marquee-asterisk">*</span>' : ''}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderTeamSquadCardBodyHtml(team) {
    const roster = team.playing_roster || team.players || [];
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
      <div class="team-squad-header">
        <span class="team-inline">
          ${renderTeamLogoHtml(team.name, team.logo_url, true)}
          <h3 class="team-squad-title">${escapeHtml(team.name)}</h3>
        </span>
        <span class="sport-badge">${roster.length} / 14 Playing</span>
      </div>
      ${renderTeamLeadershipHtml(team)}
      <div>
        <div class="role-label" style="margin-bottom:0.45rem;">Playing Roster (Manager + Marquee * + 12 Squad · Owner Excluded)</div>
        ${squadHtml}
      </div>
    `;
  }

  let modalBackdropEl = null;

  function closeTeamRosterModal() {
    if (modalBackdropEl) {
      modalBackdropEl.classList.add('hidden');
      document.body.style.overflow = '';
    }
  }

  function openTeamRosterModal(team) {
    if (!team) return;
    if (!modalBackdropEl) {
      modalBackdropEl = document.createElement('div');
      modalBackdropEl.className = 'olympus-modal-backdrop hidden';
      modalBackdropEl.setAttribute('role', 'dialog');
      modalBackdropEl.setAttribute('aria-modal', 'true');
      modalBackdropEl.innerHTML = `
        <div class="tablet olympus-modal-card">
          <button type="button" class="olympus-modal-close" aria-label="Close">&times;</button>
          <div class="olympus-modal-body team-squad-card"></div>
        </div>
      `;
      document.body.appendChild(modalBackdropEl);

      modalBackdropEl.addEventListener('click', (e) => {
        if (e.target === modalBackdropEl) closeTeamRosterModal();
      });
      modalBackdropEl.querySelector('.olympus-modal-close').addEventListener('click', closeTeamRosterModal);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeTeamRosterModal();
      });
    }

    const body = modalBackdropEl.querySelector('.olympus-modal-body');
    body.innerHTML = renderTeamSquadCardBodyHtml(team);
    modalBackdropEl.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function bindStandingsTeamClicks(containerEl, getTeamsFn) {
    if (!containerEl) return;
    containerEl.querySelectorAll('[data-standings-team-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const teamId = Number(btn.dataset.standingsTeamId);
        const teams = typeof getTeamsFn === 'function' ? getTeamsFn() : [];
        const team = teams.find((t) => t.id === teamId);
        if (team) openTeamRosterModal(team);
      });
    });
  }

  return {
    SPORTS,
    STAGE_ORDER,
    STAGE_LABELS,
    getSportLabel,
    getSportIconSvg,
    escapeHtml,
    formatDateTime,
    renderTeamLogoHtml,
    renderTeamLeadershipHtml,
    renderTeamSquadCardBodyHtml,
    openTeamRosterModal,
    bindStandingsTeamClicks,
    renderBadmintonTieDetailsHtml,
    renderSportDataDetailsHtml,
    renderStandingsTableHtml,
    renderSportTabsHtml,
    renderGroupsAndFixturesPublicHtml,
    SWORDS_SVG,
    LAUREL_SVG,
    SHIELD_SVG,
    TROPHY_SVG,
    BOLT_SVG,
    CROWN_SVG,
    MANAGER_SVG,
    STAR_SVG,
  };
})();
