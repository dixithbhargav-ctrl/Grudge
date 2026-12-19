'use strict';

(function () {
  const {
    SPORTS,
    STAGE_LABELS,
    getSportLabel,
    escapeHtml,
    formatDateTime,
    renderTeamLogoHtml,
    renderTeamLeadershipHtml,
    bindStandingsTeamClicks,
    renderStandingsTableHtml,
    renderSportTabsHtml,
    renderGroupsAndFixturesPublicHtml,
    MANAGER_SVG,
    STAR_SVG,
  } = window.OlympusCommon;

  const state = {
    hasAdmins: false,
    authenticated: false,
    admin: null,
    maxVideoMb: 200,
    subtitle: 'Where Legends Clash',
    sports: SPORTS,
    teams: [],
    matches: [],
    standings: [],
    announcements: [],
    groups: {},
    fixtures: [],
    admins: [],
    activeTab: 'teams',
    activeFixtureSport: SPORTS[0].id,
    activeAnnouncementSport: SPORTS[0].id,
    editingTeamId: null,
    editingAnnouncementId: null,
    selectedPlayerTeamId: '',
    editingPlayerId: null,
  };

  // Views & Global elements
  const globalAlertEl = document.getElementById('global-alert');
  const setupViewEl = document.getElementById('setup-view');
  const loginViewEl = document.getElementById('login-view');
  const dashboardViewEl = document.getElementById('dashboard-view');
  const setupErrorEl = document.getElementById('setup-error');
  const loginErrorEl = document.getElementById('login-error');
  const currentAdminNameEl = document.getElementById('current-admin-name');

  // Auth forms
  const setupForm = document.getElementById('setup-form');
  const loginForm = document.getElementById('login-form');
  const logoutBtn = document.getElementById('logout-btn');

  // Team elements
  const teamForm = document.getElementById('team-form');
  const teamNameInput = document.getElementById('team-name-input');
  const teamLogoInput = document.getElementById('team-logo-input');
  const teamOwnerInput = document.getElementById('team-owner-input');
  const teamManagerInput = document.getElementById('team-manager-input');
  const teamMarqueeInput = document.getElementById('team-marquee-input');
  const teamCapCounter = document.getElementById('team-cap-counter');
  const adminTeamsList = document.getElementById('admin-teams-list');

  // Players tab elements
  const playerTeamSelect = document.getElementById('player-team-select');
  const playerTeamSummary = document.getElementById('player-team-summary');
  const playerSquadCounter = document.getElementById('player-squad-counter');
  const playingRosterCounter = document.getElementById('playing-roster-counter');
  const playerForm = document.getElementById('player-form');
  const playerNameInput = document.getElementById('player-name-input');
  const playerSubmitBtn = document.getElementById('player-submit-btn');
  const adminPlayersList = document.getElementById('admin-players-list');

  // Groups & Fixtures elements
  const adminFixtureSportTabs = document.getElementById('admin-fixture-sport-tabs');
  const groupAForm = document.getElementById('group-a-form');
  const groupBForm = document.getElementById('group-b-form');
  const groupATeamSelect = document.getElementById('group-a-team-select');
  const groupBTeamSelect = document.getElementById('group-b-team-select');
  const adminGroupAList = document.getElementById('admin-group-a-list');
  const adminGroupBList = document.getElementById('admin-group-b-list');
  const fixtureForm = document.getElementById('fixture-form');
  const fixtureFormTitle = document.getElementById('fixture-form-title');
  const fixtureEditId = document.getElementById('fixture-edit-id');
  const fixtureStage = document.getElementById('fixture-stage');
  const fixtureLabel = document.getElementById('fixture-label');
  const fixtureTeamA = document.getElementById('fixture-team-a');
  const fixtureTeamB = document.getElementById('fixture-team-b');
  const genericTeamPairFields = document.getElementById('generic-team-pair-fields');
  const fixtureStatus = document.getElementById('fixture-status');
  const fixtureScoreA = document.getElementById('fixture-score-a');
  const fixtureScoreB = document.getElementById('fixture-score-b');
  const fixtureScoreAWrap = document.getElementById('fixture-score-a-wrap');
  const fixtureScoreBWrap = document.getElementById('fixture-score-b-wrap');
  const fixtureWinnerWrap = document.getElementById('fixture-winner-wrap');
  const badmintonTiePanel = document.getElementById('badminton-tie-panel');
  const sportSpecificPanel = document.getElementById('sport-specific-panel');
  const fixtureWinner = document.getElementById('fixture-winner');
  const fixtureNextId = document.getElementById('fixture-next-id');
  const fixtureNextSlot = document.getElementById('fixture-next-slot');
  const fixtureTime = document.getElementById('fixture-time');
  const fixtureCancelBtn = document.getElementById('fixture-cancel-btn');
  const genGroupFixturesBtn = document.getElementById('gen-group-fixtures-btn');
  const genKnockoutBtn = document.getElementById('gen-knockout-btn');
  const adminFixturesBoard = document.getElementById('admin-fixtures-board');
  const adminFixturesList = document.getElementById('admin-fixtures-list');

  // Standings preview
  const adminStandingsContainer = document.getElementById('admin-standings-container');

  // Announcements
  const announcementForm = document.getElementById('announcement-form');
  const announcementSport = document.getElementById('announcement-sport');
  const announcementText = document.getElementById('announcement-text');
  const announcementVideo = document.getElementById('announcement-video');
  const announcementSubmitBtn = document.getElementById('announcement-submit-btn');
  const announcementProgressWrap = document.getElementById('announcement-progress-wrap');
  const announcementProgressFill = document.getElementById('announcement-progress-fill');
  const announcementProgressLabel = document.getElementById('announcement-progress-label');
  const maxVideoNote = document.getElementById('max-video-note');
  const adminAnnouncementSportTabs = document.getElementById('admin-announcement-sport-tabs');
  const adminAnnouncementsList = document.getElementById('admin-announcements-list');

  // Settings & Admins
  const subtitleForm = document.getElementById('subtitle-form');
  const subtitleInput = document.getElementById('subtitle-input');
  const passwordForm = document.getElementById('password-form');
  const addAdminForm = document.getElementById('add-admin-form');
  const adminUsersList = document.getElementById('admin-users-list');

  let alertTimer = null;

  function showAlert(message, type = 'success') {
    if (alertTimer) clearTimeout(alertTimer);
    globalAlertEl.textContent = message;
    globalAlertEl.className = `alert ${type === 'error' ? 'alert--error' : 'alert--success'}`;
    globalAlertEl.classList.remove('hidden');
    alertTimer = setTimeout(() => {
      globalAlertEl.classList.add('hidden');
    }, 5000);
  }

  function clearBoxError(el) {
    el.textContent = '';
    el.classList.add('hidden');
  }

  function showBoxError(el, msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function handleSessionExpired() {
    state.authenticated = false;
    state.admin = null;
    switchAuthView();
    showBoxError(loginErrorEl, 'Your session has expired. Please sign in again.');
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && url.startsWith('/api/admin/')) {
      handleSessionExpired();
      throw new Error(data.error || 'Session expired');
    }
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  async function apiFormData(method, url, formData) {
    const res = await fetch(url, { method, body: formData });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && url.startsWith('/api/admin/')) {
      handleSessionExpired();
      throw new Error(data.error || 'Session expired');
    }
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function uploadWithProgress(method, url, formData, progressEls) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url);

      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable || !progressEls) return;
        const pct = Math.round((e.loaded / e.total) * 100);
        progressEls.wrap.classList.add('is-visible');
        progressEls.fill.style.width = `${pct}%`;
        progressEls.label.textContent = pct < 100 ? `Uploading... ${pct}%` : 'Processing on Olympus...';
      };

      xhr.onload = () => {
        let data = {};
        try {
          data = JSON.parse(xhr.responseText || '{}');
        } catch {
          data = {};
        }
        if (xhr.status === 401) {
          handleSessionExpired();
          return reject(new Error(data.error || 'Session expired'));
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          return resolve(data);
        }
        reject(new Error(data.error || `Upload failed (${xhr.status})`));
      };

      xhr.onerror = () => reject(new Error('Network error during upload.'));
      xhr.send(formData);
    });
  }

  function switchAuthView() {
    setupViewEl.classList.add('hidden');
    loginViewEl.classList.add('hidden');
    dashboardViewEl.classList.add('hidden');

    if (!state.hasAdmins) {
      setupViewEl.classList.remove('hidden');
    } else if (!state.authenticated) {
      loginViewEl.classList.remove('hidden');
    } else {
      dashboardViewEl.classList.remove('hidden');
    }
  }

  function activateTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab));
  });

  // --- Teams Tab (with Logos, Owner, Team Manager, Marquee Player *, Max 8 Teams) ---
  function renderTeamsList() {
    const teamCount = state.teams.length;
    const atTeamCap = teamCount >= 8;
    teamCapCounter.textContent = `${teamCount} / 8 Teams`;
    teamNameInput.disabled = atTeamCap;
    teamLogoInput.disabled = atTeamCap;
    teamOwnerInput.disabled = atTeamCap;
    teamManagerInput.disabled = atTeamCap;
    teamMarqueeInput.disabled = atTeamCap;
    const addTeamBtn = teamForm.querySelector('button[type="submit"]');
    if (addTeamBtn) {
      addTeamBtn.disabled = atTeamCap;
      addTeamBtn.textContent = atTeamCap ? 'Roster Full (8 / 8 Teams)' : 'Add Team';
    }

    if (teamCount === 0) {
      adminTeamsList.innerHTML = '<div class="empty-state">No teams enlisted yet.</div>';
      return;
    }

    adminTeamsList.innerHTML = state.teams
      .map((t) => {
        const isEditing = state.editingTeamId === t.id;
        if (isEditing) {
          return `
            <div class="admin-item" style="display:block;">
              <form class="form-grid" data-edit-team-form="${t.id}">
                <div class="form-row-2">
                  <div class="field">
                    <label>Team Name</label>
                    <input type="text" class="input" data-rename-input="${t.id}" value="${escapeHtml(t.name)}" maxlength="60" required />
                  </div>
                  <div class="field">
                    <label>Replace Logo (Optional)</label>
                    <input type="file" class="input" accept="image/png,image/jpeg,image/webp,image/gif" data-logo-input="${t.id}" />
                  </div>
                </div>
                <div class="form-row-3">
                  <div class="field">
                    <label>Owner (Non-Playing)</label>
                    <input type="text" class="input" data-owner-input="${t.id}" value="${escapeHtml(t.owner_name || '')}" maxlength="60" />
                  </div>
                  <div class="field">
                    <label>Team Manager</label>
                    <input type="text" class="input" data-manager-input="${t.id}" value="${escapeHtml(t.manager_name || '')}" maxlength="60" />
                  </div>
                  <div class="field">
                    <label>Marquee Player (*) · Star Athlete</label>
                    <input type="text" class="input" data-marquee-input="${t.id}" value="${escapeHtml(t.marquee_player || '')}" maxlength="60" />
                  </div>
                </div>
                ${
                  t.logo_url
                    ? `<label class="checkbox-row">
                        <input type="checkbox" data-remove-logo="${t.id}" />
                        <span>Remove current team logo</span>
                      </label>`
                    : ''
                }
                <div class="admin-item-actions">
                  <button type="submit" class="btn btn--gold btn--sm">Save Team</button>
                  <button type="button" class="btn btn--ghost btn--sm" data-cancel-team="${t.id}">Cancel</button>
                </div>
              </form>
            </div>
          `;
        }
        return `
          <div class="admin-item" style="display:block;">
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.75rem; margin-bottom:0.75rem;">
              <span class="team-inline">
                ${renderTeamLogoHtml(t.name, t.logo_url, true)}
                <strong>${escapeHtml(t.name)}</strong>
                <span class="sport-badge">${t.playing_count || 0} / 14 Playing</span>
              </span>
              <div class="admin-item-actions">
                <button type="button" class="btn btn--ghost btn--sm" data-manage-players="${t.id}">Players (${t.player_count || 0}/12)</button>
                <button type="button" class="btn btn--ghost btn--sm" data-edit-team="${t.id}">Edit / Logo</button>
                <button type="button" class="btn btn--danger btn--sm" data-delete-team="${t.id}">Delete</button>
              </div>
            </div>
            ${renderTeamLeadershipHtml(t)}
          </div>
        `;
      })
      .join('');

    adminTeamsList.querySelectorAll('[data-manage-players]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedPlayerTeamId = btn.dataset.managePlayers;
        activateTab('players');
        renderPlayersSection();
      });
    });

    adminTeamsList.querySelectorAll('[data-edit-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingTeamId = Number(btn.dataset.editTeam);
        renderTeamsList();
      });
    });

    adminTeamsList.querySelectorAll('[data-cancel-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingTeamId = null;
        renderTeamsList();
      });
    });

    adminTeamsList.querySelectorAll('[data-edit-team-form]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = Number(form.dataset.editTeamForm);
        const nameInput = form.querySelector(`[data-rename-input="${id}"]`);
        const ownerInput = form.querySelector(`[data-owner-input="${id}"]`);
        const managerInput = form.querySelector(`[data-manager-input="${id}"]`);
        const marqueeInput = form.querySelector(`[data-marquee-input="${id}"]`);
        const logoFileEl = form.querySelector(`[data-logo-input="${id}"]`);
        const removeLogoEl = form.querySelector(`[data-remove-logo="${id}"]`);
        const name = nameInput ? nameInput.value.trim() : '';
        if (!name) return showAlert('Team name cannot be empty.', 'error');

        const fd = new FormData();
        fd.append('name', name);
        fd.append('owner_name', ownerInput ? ownerInput.value.trim() : '');
        fd.append('manager_name', managerInput ? managerInput.value.trim() : '');
        fd.append('marquee_player', marqueeInput ? marqueeInput.value.trim() : '');
        if (removeLogoEl && removeLogoEl.checked) fd.append('remove_logo', '1');
        if (logoFileEl && logoFileEl.files && logoFileEl.files[0]) {
          fd.append('logo', logoFileEl.files[0]);
        }

        try {
          await apiFormData('PUT', `/api/admin/teams/${id}`, fd);
          state.editingTeamId = null;
          showAlert('Team updated.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });

    adminTeamsList.querySelectorAll('[data-delete-team]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.deleteTeam);
        const team = state.teams.find((t) => t.id === id);
        const label = team ? team.name : 'this team';
        if (!confirm(`Delete "${label}"? All battles, players, and group entries involving this team will also be removed.`)) {
          return;
        }
        try {
          await apiJson(`/api/admin/teams/${id}`, { method: 'DELETE' });
          showAlert('Team deleted.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });
  }

  // --- Players Tab (Admin-only, 12 Added Players + Team Manager + Marquee * = 14 Playing Roster; Owner excluded) ---
  function renderPlayersSection() {
    if (state.teams.length === 0) {
      playerTeamSelect.innerHTML = '<option value="">-- Enlist a team first --</option>';
      playerTeamSummary.innerHTML = '<div class="empty-state">Add a team first in the Teams tab.</div>';
      playerSquadCounter.textContent = '0 / 12 Added Players';
      playingRosterCounter.textContent = '0 / 14 Playing Roster';
      playerNameInput.disabled = true;
      playerSubmitBtn.disabled = true;
      adminPlayersList.innerHTML = '';
      return;
    }

    if (!state.selectedPlayerTeamId || !state.teams.some((t) => String(t.id) === String(state.selectedPlayerTeamId))) {
      state.selectedPlayerTeamId = String(state.teams[0].id);
    }

    playerTeamSelect.innerHTML = state.teams
      .map(
        (t) =>
          `<option value="${t.id}" ${String(t.id) === String(state.selectedPlayerTeamId) ? 'selected' : ''}>${escapeHtml(
            t.name
          )} (${t.player_count || 0}/12 added · ${t.playing_count || 0}/14 playing)</option>`
      )
      .join('');

    const team = state.teams.find((t) => String(t.id) === String(state.selectedPlayerTeamId));
    if (!team) return;

    const players = team.players || [];
    const roster = team.playing_roster || [];
    const atCap = players.length >= 12;
    playerSquadCounter.textContent = `${players.length} / 12 Added Players`;
    playingRosterCounter.textContent = `${roster.length} / 14 Playing Roster`;
    playerNameInput.disabled = atCap;
    playerSubmitBtn.disabled = atCap;
    playerSubmitBtn.textContent = atCap ? 'Added Squad Full (12 / 12)' : 'Add Player';

    playerTeamSummary.innerHTML = `
      <div style="display:flex; align-items:center; gap:0.65rem; margin-bottom:0.75rem;">
        ${renderTeamLogoHtml(team.name, team.logo_url, true)}
        <strong style="font-family:var(--font-heading); font-size:1.1rem; color:var(--gold-bright);">${escapeHtml(team.name)}</strong>
      </div>
      ${renderTeamLeadershipHtml(team)}
    `;

    if (roster.length === 0) {
      adminPlayersList.innerHTML =
        '<div class="empty-state">No playing roster members yet. Set Team Manager / Marquee Player (*) on the team or add up to 12 squad players above.</div>';
      return;
    }

    adminPlayersList.innerHTML = roster
      .map((entry, idx) => {
        if (entry.role === 'manager') {
          return `
            <div class="admin-item">
              <div class="admin-item-info">
                <span class="team-inline">
                  <span class="sport-badge">#${idx + 1}</span>
                  <strong>${escapeHtml(entry.name)}</strong>
                  <span class="sport-badge">${MANAGER_SVG}<span>Team Manager · Eligible</span></span>
                </span>
              </div>
              <div class="admin-item-actions">
                <span style="font-size:0.8rem; color:var(--text-muted);">Edit in Teams tab</span>
              </div>
            </div>
          `;
        }

        if (entry.role === 'marquee') {
          return `
            <div class="admin-item">
              <div class="admin-item-info">
                <span class="team-inline">
                  <span class="sport-badge">#${idx + 1}</span>
                  <strong>${escapeHtml(entry.name)}</strong>
                  <span class="sport-badge" style="color:#ffe885; border-color:rgba(245,215,110,0.55); background:rgba(212,175,55,0.16);">${STAR_SVG}<span>Marquee (*) · Star Athlete</span></span>
                </span>
              </div>
              <div class="admin-item-actions">
                <span style="font-size:0.8rem; color:var(--text-muted);">Edit in Teams tab</span>
              </div>
            </div>
          `;
        }

        if (state.editingPlayerId === entry.id) {
          return `
            <div class="admin-item" style="display:block;">
              <form class="form-grid" data-edit-player-form="${entry.id}">
                <div class="field">
                  <label>Player Name</label>
                  <input type="text" class="input" data-edit-player-name="${entry.id}" value="${escapeHtml(entry.name)}" maxlength="60" required />
                </div>
                <div class="admin-item-actions">
                  <button type="submit" class="btn btn--gold btn--sm">Save</button>
                  <button type="button" class="btn btn--ghost btn--sm" data-cancel-player="${entry.id}">Cancel</button>
                </div>
              </form>
            </div>
          `;
        }

        return `
          <div class="admin-item">
            <div class="admin-item-info">
              <span class="team-inline">
                <span class="sport-badge">#${idx + 1}</span>
                <strong>${escapeHtml(entry.name)}</strong>
              </span>
            </div>
            <div class="admin-item-actions">
              <button type="button" class="btn btn--ghost btn--sm" data-edit-player="${entry.id}">Edit</button>
              <button type="button" class="btn btn--danger btn--sm" data-delete-player="${entry.id}">Remove</button>
            </div>
          </div>
        `;
      })
      .join('');

    adminPlayersList.querySelectorAll('[data-edit-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingPlayerId = Number(btn.dataset.editPlayer);
        renderPlayersSection();
      });
    });

    adminPlayersList.querySelectorAll('[data-cancel-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingPlayerId = null;
        renderPlayersSection();
      });
    });

    adminPlayersList.querySelectorAll('[data-edit-player-form]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = Number(form.dataset.editPlayerForm);
        const nameEl = form.querySelector(`[data-edit-player-name="${id}"]`);
        const name = nameEl ? nameEl.value.trim() : '';
        if (!name) return showAlert('Player name cannot be empty.', 'error');
        try {
          await apiJson(`/api/admin/players/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ name }),
          });
          state.editingPlayerId = null;
          showAlert('Player updated.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });

    adminPlayersList.querySelectorAll('[data-delete-player]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.deletePlayer);
        if (!confirm('Remove this player from the squad?')) return;
        try {
          await apiJson(`/api/admin/players/${id}`, { method: 'DELETE' });
          showAlert('Player removed from squad.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });
  }

  playerTeamSelect.addEventListener('change', () => {
    state.selectedPlayerTeamId = playerTeamSelect.value;
    state.editingPlayerId = null;
    renderPlayersSection();
  });

  // --- Groups & Fixtures Tab (7 Sports) ---
  const BADMINTON_EVENTS = [
    { key: 'mixed_doubles', label: '1. Mixed Doubles' },
    { key: 'mens_doubles', label: "2. Men's Doubles" },
    { key: 'mens_doubles_tie', label: "3. Men's Doubles — Tie / Third Rubber" },
  ];

  function createEmptyBadmintonDraft() {
    return {
      rubbers: BADMINTON_EVENTS.map((ev) => ({
        event: ev.key,
        label: ev.label,
        players_a: ['', ''],
        players_b: ['', ''],
        sets: [
          { a: '', b: '' },
          { a: '', b: '' },
          { a: '', b: '' },
        ],
      })),
    };
  }

  let badmintonDraft = createEmptyBadmintonDraft();

  function computeRubberWinner(sets) {
    let wonA = 0;
    let wonB = 0;
    for (const s of sets) {
      if (s.a === '' || s.b === '' || s.a === null || s.b === null) continue;
      const sa = Number(s.a);
      const sb = Number(s.b);
      if (Number.isNaN(sa) || Number.isNaN(sb) || sa === sb) continue;
      if (sa > sb) wonA += 1;
      else wonB += 1;
    }
    if (wonA >= 2 && wonA > wonB) return 'a';
    if (wonB >= 2 && wonB > wonA) return 'b';
    return null;
  }

  function renderBadmintonTiePanel() {
    const isBadmintonCompleted =
      state.activeFixtureSport === 'badminton' && fixtureStatus.value === 'completed';

    fixtureScoreAWrap.classList.toggle('hidden', isBadmintonCompleted);
    fixtureScoreBWrap.classList.toggle('hidden', isBadmintonCompleted);
    fixtureWinnerWrap.classList.toggle('hidden', isBadmintonCompleted);
    badmintonTiePanel.classList.toggle('hidden', !isBadmintonCompleted);

    if (!isBadmintonCompleted) return;

    const teamAObj = state.teams.find((t) => String(t.id) === String(fixtureTeamA.value));
    const teamBObj = state.teams.find((t) => String(t.id) === String(fixtureTeamB.value));
    const rosterA = teamAObj ? teamAObj.playing_roster || [] : [];
    const rosterB = teamBObj ? teamBObj.playing_roster || [] : [];
    const targetPts = fixtureStage.value === 'final' ? 21 : 15;

    const r1Winner = computeRubberWinner(badmintonDraft.rubbers[0].sets);
    const r2Winner = computeRubberWinner(badmintonDraft.rubbers[1].sets);
    const thirdRequired = Boolean(r1Winner && r2Winner && r1Winner !== r2Winner);
    const decidedTwoZero = Boolean(r1Winner && r2Winner && r1Winner === r2Winner);

    const buildRosterOptions = (roster, selectedVal, excludedNames) => {
      const opts = ['<option value="">-- Select player --</option>'];
      for (const p of roster) {
        const lower = p.name.toLowerCase();
        const isCurrent = selectedVal && selectedVal.toLowerCase() === lower;
        if (excludedNames.has(lower) && !isCurrent) continue;
        const roleTag =
          p.role === 'marquee' ? ' (*)' : p.role === 'manager' ? ' (Mgr)' : '';
        opts.push(
          `<option value="${escapeHtml(p.name)}" ${isCurrent ? 'selected' : ''}>${escapeHtml(
            p.name + roleTag
          )}</option>`
        );
      }
      return opts.join('');
    };

    const usedA = new Set();
    const usedB = new Set();
    badmintonDraft.rubbers.forEach((r, rIdx) => {
      if (rIdx === 2 && !thirdRequired) return;
      r.players_a.forEach((n) => n && usedA.add(n.toLowerCase()));
      r.players_b.forEach((n) => n && usedB.add(n.toLowerCase()));
    });

    const cardsHtml = badmintonDraft.rubbers
      .map((r, rIdx) => {
        const isThird = rIdx === 2;
        const isLocked = isThird && !thirdRequired;
        const rWinner = computeRubberWinner(r.sets);
        const winnerBadge = isLocked
          ? `<span class="badminton-rubber-badge">${
              decidedTwoZero ? 'Not Played — Tie Decided 2-0' : 'Played only if first 2 rubbers split 1-1'
            }</span>`
          : rWinner
          ? `<span class="badminton-rubber-badge is-won">${escapeHtml(
              rWinner === 'a' ? (teamAObj ? teamAObj.name : 'Team A') : (teamBObj ? teamBObj.name : 'Team B')
            )} Won</span>`
          : '<span class="badminton-rubber-badge">Best of 3 Sets</span>';

        const setsHtml = r.sets
          .map(
            (s, sIdx) => `
              <div class="badminton-set-box">
                <div class="badminton-set-box-title">Set ${sIdx + 1}${sIdx === 2 ? ' (Decider)' : ''}</div>
                <div class="badminton-set-inputs">
                  <input type="number" class="input" min="0" max="40" placeholder="A" value="${escapeHtml(
                    s.a
                  )}" data-bd-r="${rIdx}" data-bd-s="${sIdx}" data-bd-side="a" ${isLocked ? 'disabled' : ''} />
                  <span style="color:var(--text-muted); font-weight:700;">-</span>
                  <input type="number" class="input" min="0" max="40" placeholder="B" value="${escapeHtml(
                    s.b
                  )}" data-bd-r="${rIdx}" data-bd-s="${sIdx}" data-bd-side="b" ${isLocked ? 'disabled' : ''} />
                </div>
              </div>
            `
          )
          .join('');

        return `
          <div class="badminton-rubber-card ${isLocked ? 'is-disabled' : ''}">
            <div class="badminton-rubber-head">
              <strong style="color:var(--gold-bright); font-family:var(--font-heading); font-size:0.9rem;">${escapeHtml(
                r.label
              )}</strong>
              ${winnerBadge}
            </div>
            <div class="form-row-2">
              <div class="field">
                <label>${escapeHtml(teamAObj ? teamAObj.name : 'Team A')} — 2 Players (No Repeats)</label>
                <div class="form-row-2">
                  <select class="select" data-bd-player-r="${rIdx}" data-bd-team="a" data-bd-slot="0" ${
                    isLocked ? 'disabled' : ''
                  }>
                    ${buildRosterOptions(rosterA, r.players_a[0], usedA)}
                  </select>
                  <select class="select" data-bd-player-r="${rIdx}" data-bd-team="a" data-bd-slot="1" ${
                    isLocked ? 'disabled' : ''
                  }>
                    ${buildRosterOptions(rosterA, r.players_a[1], usedA)}
                  </select>
                </div>
              </div>
              <div class="field">
                <label>${escapeHtml(teamBObj ? teamBObj.name : 'Team B')} — 2 Players (No Repeats)</label>
                <div class="form-row-2">
                  <select class="select" data-bd-player-r="${rIdx}" data-bd-team="b" data-bd-slot="0" ${
                    isLocked ? 'disabled' : ''
                  }>
                    ${buildRosterOptions(rosterB, r.players_b[0], usedB)}
                  </select>
                  <select class="select" data-bd-player-r="${rIdx}" data-bd-team="b" data-bd-slot="1" ${
                    isLocked ? 'disabled' : ''
                  }>
                    ${buildRosterOptions(rosterB, r.players_b[1], usedB)}
                  </select>
                </div>
              </div>
            </div>
            <div class="badminton-sets-grid">${setsHtml}</div>
          </div>
        `;
      })
      .join('');

    badmintonTiePanel.innerHTML = `
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.5rem;">
        <strong style="font-family:var(--font-heading); color:var(--gold-bright); letter-spacing:0.06em;">
          Badminton Tie Events (3 Rubbers · No Repeated Players)
        </strong>
        <span class="sport-badge">Best of 3 · Games to ${targetPts} pts</span>
      </div>
      ${
        !teamAObj || !teamBObj
          ? '<div class="alert alert--error" style="margin:0;">Select both Team A and Team B above to populate player dropdowns.</div>'
          : ''
      }
      ${cardsHtml}
    `;

    badmintonTiePanel.querySelectorAll('[data-bd-player-r]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const rIdx = Number(sel.dataset.bdPlayerR);
        const teamKey = sel.dataset.bdTeam === 'a' ? 'players_a' : 'players_b';
        const slot = Number(sel.dataset.bdSlot);
        badmintonDraft.rubbers[rIdx][teamKey][slot] = sel.value;
        renderBadmintonTiePanel();
      });
    });

    badmintonTiePanel.querySelectorAll('[data-bd-r]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const rIdx = Number(inp.dataset.bdR);
        const sIdx = Number(inp.dataset.bdS);
        const side = inp.dataset.bdSide;
        badmintonDraft.rubbers[rIdx].sets[sIdx][side] = inp.value;
      });
      inp.addEventListener('change', () => {
        renderBadmintonTiePanel();
      });
    });
  }

  function createEmptySportDraft() {
    return {
      penalties: {
        used: false,
        pen5_a: '',
        pen5_b: '',
        sd_a: '',
        sd_b: '',
        female_first_confirmed: true,
        female_taker_a: '',
        female_taker_b: '',
      },
      innings: {
        runs_a: '',
        wickets_a: '',
        overs_a: '',
        runs_b: '',
        wickets_b: '',
        overs_b: '',
      },
      entries: [0, 1, 2, 3].map(() => ({ team_id: '', position: '', time: '' })),
    };
  }

  let sportDraft = createEmptySportDraft();

  function renderSportSpecificPanel() {
    const sport = state.activeFixtureSport;
    const isCompleted = fixtureStatus.value === 'completed';
    const isRelay = sport === 'relay-4x100m';
    const isCricketCompleted = sport === 'cricket' && isCompleted;
    const isBadmintonCompleted = sport === 'badminton' && isCompleted;
    const isOneSet = sport === 'volleyball' || sport === 'basketball';

    // Show/hide Team A/B pair and generic scores
    genericTeamPairFields.classList.toggle('hidden', isRelay);
    const scoreALabel = fixtureScoreAWrap.querySelector('label');
    const scoreBLabel = fixtureScoreBWrap.querySelector('label');
    if (scoreALabel) scoreALabel.textContent = isOneSet ? 'Team A Score (1 Set)' : 'Team A Score';
    if (scoreBLabel) scoreBLabel.textContent = isOneSet ? 'Team B Score (1 Set)' : 'Team B Score';

    const hideScores = isBadmintonCompleted || isCricketCompleted || isRelay;
    fixtureScoreAWrap.classList.toggle('hidden', hideScores);
    fixtureScoreBWrap.classList.toggle('hidden', hideScores);

    const sfOpt = fixtureStage.querySelector('option[value="semifinal"]');
    if (sfOpt) sfOpt.disabled = isRelay;
    if (isRelay && fixtureStage.value === 'semifinal') {
      fixtureStage.value = 'group_a';
    }
    genKnockoutBtn.classList.toggle('hidden', isRelay);

    if (isRelay) {
      fixtureWinnerWrap.classList.add('hidden');
      sportSpecificPanel.classList.remove('hidden');

      const teamOpts = (selId) =>
        '<option value="">-- Select Team (TBD) --</option>' +
        state.teams
          .map(
            (t) =>
              `<option value="${t.id}" ${String(t.id) === String(selId) ? 'selected' : ''}>${escapeHtml(
                t.name
              )}</option>`
          )
          .join('');

      const posOpts = (selPos) =>
        '<option value="">-- Pos --</option>' +
        [1, 2, 3, 4]
          .map(
            (n) =>
              `<option value="${n}" ${String(n) === String(selPos) ? 'selected' : ''}>${
                n === 1 ? '1st (Winner)' : n === 2 ? '2nd (Runner-up)' : `${n}th`
              }</option>`
          )
          .join('');

      const lanesHtml = sportDraft.entries
        .map(
          (e, idx) => `
            <div class="form-row-3" style="align-items:end;">
              <div class="field">
                <label>Lane ${idx + 1} Team</label>
                <select class="select" data-relay-team="${idx}">${teamOpts(e.team_id)}</select>
              </div>
              <div class="field">
                <label>Finishing Position</label>
                <select class="select" data-relay-pos="${idx}" ${!isCompleted ? 'disabled' : ''}>${posOpts(
            e.position
          )}</select>
              </div>
              <div class="field">
                <label>Time (Optional)</label>
                <input type="text" class="input" placeholder="e.g. 42.31s" value="${escapeHtml(
                  e.time
                )}" data-relay-time="${idx}" ${!isCompleted ? 'disabled' : ''} />
              </div>
            </div>
          `
        )
        .join('');

      const ptsRule =
        fixtureStage.value === 'final'
          ? 'Final: Winner = 3 pts · Runner-up = 2 pts'
          : 'Group Heat: Winner = 4 pts · Runner-up = 2 pts (Top 2 advance to Final)';

      sportSpecificPanel.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.5rem;">
          <strong style="font-family:var(--font-heading); color:var(--gold-bright);">4*100m Relay Race (4 Teams · No Semi-Finals)</strong>
          <span class="sport-badge">${ptsRule}</span>
        </div>
        ${lanesHtml}
      `;

      sportSpecificPanel.querySelectorAll('[data-relay-team]').forEach((el) => {
        el.addEventListener('change', () => {
          sportDraft.entries[Number(el.dataset.relayTeam)].team_id = el.value;
        });
      });
      sportSpecificPanel.querySelectorAll('[data-relay-pos]').forEach((el) => {
        el.addEventListener('change', () => {
          sportDraft.entries[Number(el.dataset.relayPos)].position = el.value;
        });
      });
      sportSpecificPanel.querySelectorAll('[data-relay-time]').forEach((el) => {
        el.addEventListener('input', () => {
          sportDraft.entries[Number(el.dataset.relayTime)].time = el.value;
        });
      });
      return;
    }

    if (isCricketCompleted) {
      fixtureWinnerWrap.classList.add('hidden');
      sportSpecificPanel.classList.remove('hidden');
      const teamAName = (state.teams.find((t) => String(t.id) === String(fixtureTeamA.value)) || {}).name || 'Team A';
      const teamBName = (state.teams.find((t) => String(t.id) === String(fixtureTeamB.value)) || {}).name || 'Team B';
      const inn = sportDraft.innings;

      sportSpecificPanel.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.5rem;">
          <strong style="font-family:var(--font-heading); color:var(--gold-bright);">Cricket Innings Scorecard</strong>
          <span class="sport-badge">Runs / Wickets / Overs</span>
        </div>
        <div class="badminton-rubber-card">
          <strong style="color:var(--gold-bright); font-size:0.86rem;">1st Innings — ${escapeHtml(teamAName)}</strong>
          <div class="form-row-3">
            <div class="field">
              <label>Runs</label>
              <input type="number" class="input" min="0" placeholder="e.g. 112" value="${escapeHtml(inn.runs_a)}" data-cr="runs_a" />
            </div>
            <div class="field">
              <label>Wickets (0-10)</label>
              <input type="number" class="input" min="0" max="10" placeholder="e.g. 4" value="${escapeHtml(inn.wickets_a)}" data-cr="wickets_a" />
            </div>
            <div class="field">
              <label>Overs</label>
              <input type="text" class="input" placeholder="e.g. 6.0 or 5.4" value="${escapeHtml(inn.overs_a)}" data-cr="overs_a" />
            </div>
          </div>
        </div>
        <div class="badminton-rubber-card">
          <strong style="color:var(--gold-bright); font-size:0.86rem;">2nd Innings — ${escapeHtml(teamBName)}</strong>
          <div class="form-row-3">
            <div class="field">
              <label>Runs</label>
              <input type="number" class="input" min="0" placeholder="e.g. 108" value="${escapeHtml(inn.runs_b)}" data-cr="runs_b" />
            </div>
            <div class="field">
              <label>Wickets (0-10)</label>
              <input type="number" class="input" min="0" max="10" placeholder="e.g. 7" value="${escapeHtml(inn.wickets_b)}" data-cr="wickets_b" />
            </div>
            <div class="field">
              <label>Overs</label>
              <input type="text" class="input" placeholder="e.g. 6.0 or 5.2" value="${escapeHtml(inn.overs_b)}" data-cr="overs_b" />
            </div>
          </div>
        </div>
      `;

      sportSpecificPanel.querySelectorAll('[data-cr]').forEach((el) => {
        el.addEventListener('input', () => {
          sportDraft.innings[el.dataset.cr] = el.value;
        });
      });
      return;
    }

    // Football Penalty Shootout when score A === score B
    const sa = fixtureScoreA.value;
    const sb = fixtureScoreB.value;
    const isFootballDraw =
      sport === 'football' && isCompleted && sa !== '' && sb !== '' && Number(sa) === Number(sb);
    const isKnockout =
      fixtureStage.value === 'quarterfinal' ||
      fixtureStage.value === 'semifinal' ||
      fixtureStage.value === 'final';

    if (isFootballDraw) {
      if (isKnockout) sportDraft.penalties.used = true;
      fixtureWinnerWrap.classList.add('hidden');
      sportSpecificPanel.classList.remove('hidden');
      const p = sportDraft.penalties;
      const showSuddenDeath = p.used && p.pen5_a !== '' && p.pen5_b !== '' && Number(p.pen5_a) === Number(p.pen5_b);

      sportSpecificPanel.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.5rem;">
          <strong style="font-family:var(--font-heading); color:var(--gold-bright);">Football Penalty Shootout (Draw Tiebreaker)</strong>
          <span class="sport-badge">5 Penalties · Female Takes 1st · Sudden Death if Tied</span>
        </div>
        ${
          !isKnockout
            ? `<label class="checkbox-row">
                <input type="checkbox" data-fb-used ${p.used ? 'checked' : ''} />
                <span>Decide this draw by Penalty Shootout</span>
              </label>`
            : '<div style="font-size:0.84rem; color:var(--thunder);">Knockout match ended in a draw — Penalty Shootout is required.</div>'
        }
        ${
          p.used
            ? `
              <div class="form-row-2">
                <div class="field">
                  <label>Team A (Initial 5 Penalties, 0-5)</label>
                  <input type="number" class="input" min="0" max="5" value="${escapeHtml(p.pen5_a)}" data-fb="pen5_a" />
                </div>
                <div class="field">
                  <label>Team B (Initial 5 Penalties, 0-5)</label>
                  <input type="number" class="input" min="0" max="5" value="${escapeHtml(p.pen5_b)}" data-fb="pen5_b" />
                </div>
              </div>
              <label class="checkbox-row">
                <input type="checkbox" data-fb-female ${p.female_first_confirmed ? 'checked' : ''} />
                <span>Confirmed: Female player took the 1st penalty for each team</span>
              </label>
              <div class="form-row-2">
                <div class="field">
                  <label>Team A Female 1st Taker (Optional)</label>
                  <input type="text" class="input" placeholder="Player name" value="${escapeHtml(p.female_taker_a)}" data-fb="female_taker_a" />
                </div>
                <div class="field">
                  <label>Team B Female 1st Taker (Optional)</label>
                  <input type="text" class="input" placeholder="Player name" value="${escapeHtml(p.female_taker_b)}" data-fb="female_taker_b" />
                </div>
              </div>
              ${
                showSuddenDeath
                  ? `<div class="badminton-rubber-card">
                      <strong style="color:var(--gold-bright); font-size:0.86rem;">Sudden Death (Tied after 5 penalties)</strong>
                      <div class="form-row-2">
                        <div class="field">
                          <label>Team A Sudden Death Goals</label>
                          <input type="number" class="input" min="0" value="${escapeHtml(p.sd_a)}" data-fb="sd_a" />
                        </div>
                        <div class="field">
                          <label>Team B Sudden Death Goals</label>
                          <input type="number" class="input" min="0" value="${escapeHtml(p.sd_b)}" data-fb="sd_b" />
                        </div>
                      </div>
                    </div>`
                  : ''
              }
            `
            : ''
        }
      `;

      const usedCb = sportSpecificPanel.querySelector('[data-fb-used]');
      if (usedCb) {
        usedCb.addEventListener('change', () => {
          sportDraft.penalties.used = usedCb.checked;
          renderSportSpecificPanel();
        });
      }
      const femCb = sportSpecificPanel.querySelector('[data-fb-female]');
      if (femCb) {
        femCb.addEventListener('change', () => {
          sportDraft.penalties.female_first_confirmed = femCb.checked;
        });
      }
      sportSpecificPanel.querySelectorAll('[data-fb]').forEach((el) => {
        el.addEventListener('input', () => {
          sportDraft.penalties[el.dataset.fb] = el.value;
        });
        if (el.dataset.fb === 'pen5_a' || el.dataset.fb === 'pen5_b') {
          el.addEventListener('change', renderSportSpecificPanel);
        }
      });
      return;
    }

    sportSpecificPanel.classList.add('hidden');
    sportSpecificPanel.innerHTML = '';
    if (!isBadmintonCompleted) {
      fixtureWinnerWrap.classList.remove('hidden');
    }
  }

  function syncFixtureWinnerSelect() {
    const isCompleted = fixtureStatus.value === 'completed';
    fixtureScoreA.disabled = !isCompleted;
    fixtureScoreB.disabled = !isCompleted;
    fixtureWinner.disabled = !isCompleted;

    if (!isCompleted) {
      fixtureScoreA.value = '';
      fixtureScoreB.value = '';
      fixtureWinner.innerHTML = '<option value="">-- Auto by score / Draw --</option>';
      renderBadmintonTiePanel();
      renderSportSpecificPanel();
      return;
    }

    const prevWinner = fixtureWinner.value;
    const teamAId = fixtureTeamA.value;
    const teamBId = fixtureTeamB.value;
    const teamAObj = state.teams.find((t) => String(t.id) === teamAId);
    const teamBObj = state.teams.find((t) => String(t.id) === teamBId);

    const opts = ['<option value="">-- Auto by score / Draw --</option>'];
    if (teamAObj) opts.push(`<option value="${teamAObj.id}">${escapeHtml(teamAObj.name)}</option>`);
    if (teamBObj) opts.push(`<option value="${teamBObj.id}">${escapeHtml(teamBObj.name)}</option>`);
    fixtureWinner.innerHTML = opts.join('');
    if (prevWinner && (prevWinner === teamAId || prevWinner === teamBId)) {
      fixtureWinner.value = prevWinner;
    }
    renderBadmintonTiePanel();
    renderSportSpecificPanel();
  }

  fixtureStatus.addEventListener('change', syncFixtureWinnerSelect);
  fixtureStage.addEventListener('change', () => {
    renderBadmintonTiePanel();
    renderSportSpecificPanel();
  });
  fixtureScoreA.addEventListener('change', renderSportSpecificPanel);
  fixtureScoreB.addEventListener('change', renderSportSpecificPanel);
  fixtureTeamA.addEventListener('change', () => {
    badmintonDraft.rubbers.forEach((r) => {
      r.players_a = ['', ''];
    });
    syncFixtureWinnerSelect();
  });
  fixtureTeamB.addEventListener('change', () => {
    badmintonDraft.rubbers.forEach((r) => {
      r.players_b = ['', ''];
    });
    syncFixtureWinnerSelect();
  });

  function resetFixtureForm() {
    fixtureEditId.value = '';
    const sportLabel = getSportLabel(state.activeFixtureSport);
    fixtureFormTitle.innerHTML = `Create Fixture (${escapeHtml(sportLabel)})`;
    fixtureCancelBtn.classList.add('hidden');
    fixtureStage.value = 'group_a';
    fixtureLabel.value = '';
    fixtureTeamA.value = '';
    fixtureTeamB.value = '';
    fixtureStatus.value = 'upcoming';
    fixtureScoreA.value = '';
    fixtureScoreB.value = '';
    fixtureNextId.value = '';
    fixtureNextSlot.value = 'a';
    fixtureTime.value = '';
    badmintonDraft = createEmptyBadmintonDraft();
    sportDraft = createEmptySportDraft();
    syncFixtureWinnerSelect();
  }

  fixtureCancelBtn.addEventListener('click', resetFixtureForm);

  function renderGroupsAndFixturesSection() {
    const sportId = state.activeFixtureSport;
    const sportLabel = getSportLabel(sportId);
    document.querySelectorAll('.active-fixture-sport-label').forEach((el) => {
      el.textContent = sportLabel;
    });

    const fixtureCounts = {};
    for (const s of state.sports) fixtureCounts[s.id] = 0;
    for (const f of state.fixtures) {
      fixtureCounts[f.sport] = (fixtureCounts[f.sport] || 0) + 1;
    }

    adminFixtureSportTabs.innerHTML = renderSportTabsHtml(state.sports, sportId, fixtureCounts);
    adminFixtureSportTabs.querySelectorAll('[data-sport-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeFixtureSport = btn.dataset.sportTab;
        resetFixtureForm();
        renderGroupsAndFixturesSection();
      });
    });

    // Populate Group A & Group B add selects + rosters
    const sportGroups = state.groups[sportId] || { A: [], B: [] };
    const assignedMap = new Map();
    for (const t of sportGroups.A) assignedMap.set(t.team_id, 'A');
    for (const t of sportGroups.B) assignedMap.set(t.team_id, 'B');

    const unassignedTeams = state.teams.filter((t) => !assignedMap.has(t.id));
    const buildTeamOptionList = (placeholder) => {
      if (state.teams.length === 0) return '<option value="">-- Enlist teams first --</option>';
      const list = unassignedTeams.length > 0 ? unassignedTeams : state.teams;
      return `<option value="">${placeholder}</option>` +
        list.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');
    };

    groupATeamSelect.innerHTML = buildTeamOptionList('-- Select team for Group A --');
    groupBTeamSelect.innerHTML = buildTeamOptionList('-- Select team for Group B --');

    const renderGroupAdminList = (el, groupKey, list) => {
      if (list.length === 0) {
        el.innerHTML = `<div class="empty-state" style="padding:1rem;">No teams in Group ${groupKey}.</div>`;
        return;
      }
      const otherGroup = groupKey === 'A' ? 'B' : 'A';
      el.innerHTML = list
        .map(
          (t, idx) => `
            <div class="admin-item">
              <div class="admin-item-info">
                <span class="team-inline">
                  <span class="sport-badge">#${idx + 1}</span>
                  ${renderTeamLogoHtml(t.name, t.logo_url)}
                  <strong>${escapeHtml(t.name)}</strong>
                </span>
              </div>
              <div class="admin-item-actions">
                <button type="button" class="btn btn--ghost btn--sm" data-move-group="${otherGroup}" data-team-id="${t.team_id}">
                  Move to ${otherGroup}
                </button>
                <button type="button" class="btn btn--danger btn--sm" data-remove-group="${t.team_id}">
                  Remove
                </button>
              </div>
            </div>
          `
        )
        .join('');

      el.querySelectorAll('[data-move-group]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await apiJson('/api/admin/groups', {
              method: 'POST',
              body: JSON.stringify({
                sport: sportId,
                group_name: btn.dataset.moveGroup,
                team_id: Number(btn.dataset.teamId),
              }),
            });
            showAlert(`Team moved to Group ${btn.dataset.moveGroup}.`);
            await refreshAdminData();
          } catch (err) {
            showAlert(err.message, 'error');
          }
        });
      });

      el.querySelectorAll('[data-remove-group]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await apiJson(`/api/admin/groups/${sportId}/${btn.dataset.removeGroup}`, {
              method: 'DELETE',
            });
            showAlert(`Removed from Group ${groupKey}.`);
            await refreshAdminData();
          } catch (err) {
            showAlert(err.message, 'error');
          }
        });
      });
    };

    renderGroupAdminList(adminGroupAList, 'A', sportGroups.A);
    renderGroupAdminList(adminGroupBList, 'B', sportGroups.B);

    // Populate Fixture Team A / B & Next Fixture selects
    const prevFixA = fixtureTeamA.value;
    const prevFixB = fixtureTeamB.value;
    const prevNext = fixtureNextId.value;
    const editingId = Number(fixtureEditId.value) || null;

    const teamOpts =
      '<option value="">TBD (To Be Decided)</option>' +
      state.teams.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');
    fixtureTeamA.innerHTML = teamOpts;
    fixtureTeamB.innerHTML = teamOpts;
    if (prevFixA) fixtureTeamA.value = prevFixA;
    if (prevFixB) fixtureTeamB.value = prevFixB;

    const sportFixtures = state.fixtures.filter((f) => f.sport === sportId);
    const targetCandidates = sportFixtures.filter((f) => f.id !== editingId);
    fixtureNextId.innerHTML =
      '<option value="">-- None (Manual / Final) --</option>' +
      targetCandidates
        .map((f) => {
          const stageName = STAGE_LABELS[f.stage] || f.stage;
          const lbl = f.match_label || `${f.team_a_name || 'TBD'} vs ${f.team_b_name || 'TBD'}`;
          return `<option value="${f.id}">[${escapeHtml(stageName)}] ${escapeHtml(lbl)}</option>`;
        })
        .join('');
    if (prevNext) fixtureNextId.value = prevNext;

    // Render visual progression board + interactive management list
    adminFixturesBoard.innerHTML = renderGroupsAndFixturesPublicHtml(sportGroups, sportFixtures);
    renderSportSpecificPanel();

    if (sportFixtures.length === 0) {
      adminFixturesList.innerHTML = '<div class="empty-state">No fixtures created for this sport yet.</div>';
      return;
    }

    adminFixturesList.innerHTML = sportFixtures
      .map((f) => {
        const stageName = STAGE_LABELS[f.stage] || f.stage;
        const canAdvance = f.status === 'completed' && f.winner_team_id && f.stage !== 'final';
        const scoreTxt =
          f.score_a !== null && f.score_a !== undefined ? ` (${f.score_a} - ${f.score_b})` : '';
        const winnerTxt = f.winner_name ? ` · Winner: ${escapeHtml(f.winner_name)}` : '';
        const nextTxt = f.next_fixture_id ? ` · Advances to #${f.next_fixture_id} (Slot ${f.next_slot?.toUpperCase()})` : '';
        const relayEntries =
          f.sport === 'relay-4x100m' && f.sport_data && Array.isArray(f.sport_data.entries)
            ? f.sport_data.entries.map((e) => e.team_name || 'TBD').join(' · ')
            : null;
        const matchupLine = relayEntries
          ? `<strong>${escapeHtml(relayEntries)}</strong>`
          : `<strong>${f.team_a_name ? escapeHtml(f.team_a_name) : 'TBD'}</strong> vs <strong>${
              f.team_b_name ? escapeHtml(f.team_b_name) : 'TBD'
            }</strong>${scoreTxt}`;

        return `
          <div class="admin-item">
            <div class="admin-item-info">
              <div>
                <span class="sport-badge">${escapeHtml(stageName)}</span>
                ${f.match_label ? `<strong> ${escapeHtml(f.match_label)}</strong>` : ''}
              </div>
              <div style="margin-top:0.25rem;">
                ${matchupLine}
              </div>
              <div style="font-size:0.82rem; color:var(--text-muted); margin-top:0.2rem;">
                ${f.status === 'completed' ? 'Completed' : 'Upcoming'}${winnerTxt}${nextTxt}
              </div>
            </div>
            <div class="admin-item-actions">
              ${
                canAdvance
                  ? `<button type="button" class="btn btn--gold btn--sm" data-advance-fixture="${f.id}">
                      Advance Winner &#8594;
                    </button>`
                  : ''
              }
              <button type="button" class="btn btn--ghost btn--sm" data-edit-fixture="${f.id}">Edit</button>
              <button type="button" class="btn btn--danger btn--sm" data-delete-fixture="${f.id}">Delete</button>
            </div>
          </div>
        `;
      })
      .join('');

    adminFixturesList.querySelectorAll('[data-advance-fixture]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.advanceFixture);
        try {
          await apiJson(`/api/admin/fixtures/${id}/advance`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          showAlert('Winner moved forward in the fixture table!');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });

    adminFixturesList.querySelectorAll('[data-edit-fixture]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.editFixture);
        const f = state.fixtures.find((x) => x.id === id);
        if (!f) return;
        fixtureEditId.value = String(f.id);
        fixtureFormTitle.innerHTML = `Edit Fixture (${escapeHtml(getSportLabel(f.sport))})`;
        fixtureStage.value = f.stage;
        fixtureLabel.value = f.match_label || '';
        fixtureTeamA.value = f.team_a_id ? String(f.team_a_id) : '';
        fixtureTeamB.value = f.team_b_id ? String(f.team_b_id) : '';
        fixtureStatus.value = f.status;
        badmintonDraft = createEmptyBadmintonDraft();
        sportDraft = createEmptySportDraft();
        if (f.sport === 'badminton' && f.badminton_data && Array.isArray(f.badminton_data.rubbers)) {
          f.badminton_data.rubbers.forEach((rb, idx) => {
            if (!badmintonDraft.rubbers[idx]) return;
            badmintonDraft.rubbers[idx].players_a = [
              (rb.players_a && rb.players_a[0]) || '',
              (rb.players_a && rb.players_a[1]) || '',
            ];
            badmintonDraft.rubbers[idx].players_b = [
              (rb.players_b && rb.players_b[0]) || '',
              (rb.players_b && rb.players_b[1]) || '',
            ];
            const sets = [
              { a: '', b: '' },
              { a: '', b: '' },
              { a: '', b: '' },
            ];
            (rb.sets || []).forEach((s, sIdx) => {
              if (sets[sIdx]) {
                sets[sIdx].a = s.a !== undefined && s.a !== null ? String(s.a) : '';
                sets[sIdx].b = s.b !== undefined && s.b !== null ? String(s.b) : '';
              }
            });
            badmintonDraft.rubbers[idx].sets = sets;
          });
        }
        if (f.sport === 'football' && f.sport_data && f.sport_data.penalties) {
          const p = f.sport_data.penalties;
          sportDraft.penalties = {
            used: true,
            pen5_a: p.pen5_a !== undefined && p.pen5_a !== null ? String(p.pen5_a) : '',
            pen5_b: p.pen5_b !== undefined && p.pen5_b !== null ? String(p.pen5_b) : '',
            sd_a: p.sd_a !== undefined && p.sd_a !== null ? String(p.sd_a) : '',
            sd_b: p.sd_b !== undefined && p.sd_b !== null ? String(p.sd_b) : '',
            female_first_confirmed: Boolean(p.female_first_confirmed),
            female_taker_a: p.female_taker_a || '',
            female_taker_b: p.female_taker_b || '',
          };
        }
        if (f.sport === 'cricket' && f.sport_data && f.sport_data.innings) {
          const inn = f.sport_data.innings;
          sportDraft.innings = {
            runs_a: inn.runs_a !== undefined ? String(inn.runs_a) : '',
            wickets_a: inn.wickets_a !== undefined ? String(inn.wickets_a) : '',
            overs_a: inn.overs_a !== undefined ? String(inn.overs_a) : '',
            runs_b: inn.runs_b !== undefined ? String(inn.runs_b) : '',
            wickets_b: inn.wickets_b !== undefined ? String(inn.wickets_b) : '',
            overs_b: inn.overs_b !== undefined ? String(inn.overs_b) : '',
          };
        }
        if (f.sport === 'relay-4x100m' && f.sport_data && Array.isArray(f.sport_data.entries)) {
          sportDraft.entries = [0, 1, 2, 3].map((i) => {
            const e = f.sport_data.entries[i] || {};
            return {
              team_id: e.team_id ? String(e.team_id) : '',
              position: e.position ? String(e.position) : '',
              time: e.time || '',
            };
          });
        }
        if (f.status === 'completed') {
          fixtureScoreA.value = f.score_a !== null && f.score_a !== undefined ? String(f.score_a) : '';
          fixtureScoreB.value = f.score_b !== null && f.score_b !== undefined ? String(f.score_b) : '';
        }
        syncFixtureWinnerSelect();
        if (f.status === 'completed' && f.winner_team_id) {
          fixtureWinner.value = String(f.winner_team_id);
        }
        fixtureNextId.value = f.next_fixture_id ? String(f.next_fixture_id) : '';
        fixtureNextSlot.value = f.next_slot || 'a';
        fixtureTime.value = f.match_time || '';
        fixtureCancelBtn.classList.remove('hidden');
        fixtureForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });

    adminFixturesList.querySelectorAll('[data-delete-fixture]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.deleteFixture);
        if (!confirm('Delete this fixture match?')) return;
        try {
          await apiJson(`/api/admin/fixtures/${id}`, { method: 'DELETE' });
          if (Number(fixtureEditId.value) === id) resetFixtureForm();
          showAlert('Fixture deleted.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });
  }

  // --- Announcements Tab (7 Sports) ---
  function renderAnnouncementSportSelect() {
    const prev = announcementSport.value;
    announcementSport.innerHTML = state.sports
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`)
      .join('');
    if (prev && state.sports.some((s) => s.id === prev)) {
      announcementSport.value = prev;
    } else {
      announcementSport.value = state.activeAnnouncementSport;
    }
  }

  function renderAnnouncementsList() {
    const counts = {};
    for (const s of state.sports) counts[s.id] = 0;
    for (const a of state.announcements) {
      counts[a.sport] = (counts[a.sport] || 0) + 1;
    }

    adminAnnouncementSportTabs.innerHTML = renderSportTabsHtml(
      state.sports,
      state.activeAnnouncementSport,
      counts
    );
    adminAnnouncementSportTabs.querySelectorAll('[data-sport-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeAnnouncementSport = btn.dataset.sportTab;
        announcementSport.value = state.activeAnnouncementSport;
        renderAnnouncementsList();
      });
    });

    const filtered = state.announcements.filter((a) => a.sport === state.activeAnnouncementSport);
    if (filtered.length === 0) {
      adminAnnouncementsList.innerHTML = `<div class="empty-state">No decrees published for ${escapeHtml(
        getSportLabel(state.activeAnnouncementSport)
      )} yet.</div>`;
      return;
    }

    adminAnnouncementsList.innerHTML = filtered
      .map((a) => {
        const isEditing = state.editingAnnouncementId === a.id;
        if (isEditing) {
          const sportOpts = state.sports
            .map(
              (s) =>
                `<option value="${escapeHtml(s.id)}" ${s.id === a.sport ? 'selected' : ''}>${escapeHtml(
                  s.label
                )}</option>`
            )
            .join('');
          return `
            <div class="admin-item" style="display:block;">
              <form class="form-grid" data-edit-ann-form="${a.id}">
                <div class="field">
                  <label>Sport Portion</label>
                  <select class="select" data-edit-ann-sport="${a.id}">${sportOpts}</select>
                </div>
                <div class="field">
                  <label>Decree Text</label>
                  <textarea class="textarea" data-edit-ann-text="${a.id}" maxlength="2000">${escapeHtml(a.text)}</textarea>
                </div>
                <div class="field">
                  <label>Replace Video (Optional, video/*)</label>
                  <input class="input" type="file" accept="video/*" data-edit-ann-video="${a.id}" />
                </div>
                ${
                  a.video_url
                    ? `<label class="checkbox-row">
                        <input type="checkbox" data-edit-ann-remove-video="${a.id}" />
                        <span>Remove existing attached video</span>
                      </label>`
                    : ''
                }
                <div class="progress-wrap" data-edit-ann-progress-wrap="${a.id}">
                  <div class="progress-bar-track">
                    <div class="progress-bar-fill" data-edit-ann-progress-fill="${a.id}"></div>
                  </div>
                  <div class="progress-label" data-edit-ann-progress-label="${a.id}">Uploading... 0%</div>
                </div>
                <div class="admin-item-actions">
                  <button type="submit" class="btn btn--gold btn--sm">Save Changes</button>
                  <button type="button" class="btn btn--ghost btn--sm" data-cancel-ann="${a.id}">Cancel</button>
                </div>
              </form>
            </div>
          `;
        }

        return `
          <div class="admin-item" style="display:block;">
            <div class="announcement-meta">
              <span style="display:inline-flex; align-items:center; gap:0.5rem;">
                <span class="announcement-author">${escapeHtml(a.author)}</span>
                <span class="sport-badge">${escapeHtml(getSportLabel(a.sport))}</span>
              </span>
              <span>${escapeHtml(formatDateTime(a.created_at))}</span>
            </div>
            ${a.text ? `<p class="announcement-text" style="margin-bottom:0.65rem;">${escapeHtml(a.text)}</p>` : ''}
            ${
              a.video_url
                ? `<div class="announcement-video-wrap" style="margin-bottom:0.75rem;">
                    <video controls playsinline preload="metadata" src="${escapeHtml(a.video_url)}"></video>
                  </div>`
                : ''
            }
            <div class="admin-item-actions">
              <button type="button" class="btn btn--ghost btn--sm" data-edit-ann="${a.id}">Edit</button>
              <button type="button" class="btn btn--danger btn--sm" data-delete-ann="${a.id}">Delete</button>
            </div>
          </div>
        `;
      })
      .join('');

    adminAnnouncementsList.querySelectorAll('[data-edit-ann]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingAnnouncementId = Number(btn.dataset.editAnn);
        renderAnnouncementsList();
      });
    });

    adminAnnouncementsList.querySelectorAll('[data-cancel-ann]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingAnnouncementId = null;
        renderAnnouncementsList();
      });
    });

    adminAnnouncementsList.querySelectorAll('[data-edit-ann-form]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = Number(form.dataset.editAnnForm);
        const sportEl = form.querySelector(`[data-edit-ann-sport="${id}"]`);
        const textEl = form.querySelector(`[data-edit-ann-text="${id}"]`);
        const fileEl = form.querySelector(`[data-edit-ann-video="${id}"]`);
        const removeEl = form.querySelector(`[data-edit-ann-remove-video="${id}"]`);

        const formData = new FormData();
        formData.append('sport', sportEl ? sportEl.value : state.activeAnnouncementSport);
        formData.append('text', textEl ? textEl.value.trim() : '');
        if (removeEl && removeEl.checked) formData.append('remove_video', '1');
        if (fileEl && fileEl.files && fileEl.files[0]) {
          formData.append('video', fileEl.files[0]);
        }

        const progressEls = {
          wrap: form.querySelector(`[data-edit-ann-progress-wrap="${id}"]`),
          fill: form.querySelector(`[data-edit-ann-progress-fill="${id}"]`),
          label: form.querySelector(`[data-edit-ann-progress-label="${id}"]`),
        };

        try {
          await uploadWithProgress('PUT', `/api/admin/announcements/${id}`, formData, progressEls);
          state.editingAnnouncementId = null;
          showAlert('Decree updated.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });

    adminAnnouncementsList.querySelectorAll('[data-delete-ann]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.deleteAnn);
        if (!confirm('Delete this decree and any attached video permanently?')) return;
        try {
          await apiJson(`/api/admin/announcements/${id}`, { method: 'DELETE' });
          showAlert('Decree deleted.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });
  }

  function renderAdminsList() {
    adminUsersList.innerHTML = state.admins
      .map((a) => {
        const isSelf = state.admin && a.id === state.admin.id;
        return `
          <div class="admin-item">
            <div class="admin-item-info">
              <strong>${escapeHtml(a.username)}</strong>
              ${isSelf ? '<span style="color:var(--gold-bright); font-size:0.84rem;"> (You)</span>' : ''}
              <div style="font-size:0.82rem; color:var(--text-muted);">
                Joined ${escapeHtml(formatDateTime(a.created_at))}
              </div>
            </div>
            <div class="admin-item-actions">
              ${
                isSelf
                  ? '<button type="button" class="btn btn--ghost btn--sm" disabled>Active Self</button>'
                  : `<button type="button" class="btn btn--danger btn--sm" data-delete-admin="${a.id}">Remove</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    adminUsersList.querySelectorAll('[data-delete-admin]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.deleteAdmin);
        const target = state.admins.find((a) => a.id === id);
        if (!confirm(`Remove admin "${target ? target.username : id}"?`)) return;
        try {
          await apiJson(`/api/admin/admins/${id}`, { method: 'DELETE' });
          showAlert('Admin removed.');
          await refreshAdminData();
        } catch (err) {
          showAlert(err.message, 'error');
        }
      });
    });
  }

  function renderAllDashboard() {
    currentAdminNameEl.textContent = state.admin ? state.admin.username : '';
    maxVideoNote.textContent = `max ${state.maxVideoMb} MB`;
    subtitleInput.value = state.subtitle;

    renderTeamsList();
    renderPlayersSection();
    renderGroupsAndFixturesSection();
    adminStandingsContainer.innerHTML = renderStandingsTableHtml(state.standings);
    bindStandingsTeamClicks(adminStandingsContainer, () => state.teams || []);
    renderAnnouncementSportSelect();
    renderAnnouncementsList();
    renderAdminsList();
  }

  async function refreshAdminData() {
    const data = await apiJson('/api/admin/data');
    state.admin = data.admin;
    state.maxVideoMb = data.maxVideoMb || 200;
    state.subtitle = data.subtitle || 'Where Legends Clash';
    state.sports = data.sports || SPORTS;
    state.teams = data.teams || [];
    state.matches = data.matches || [];
    state.standings = data.standings || [];
    state.announcements = data.announcements || [];
    state.groups = data.groups || {};
    state.fixtures = data.fixtures || [];
    state.admins = data.admins || [];
    renderAllDashboard();
  }

  async function init() {
    try {
      const status = await apiJson('/api/auth/status');
      state.hasAdmins = status.hasAdmins;
      state.authenticated = status.authenticated;
      state.admin = status.admin;
      switchAuthView();
      if (state.authenticated) {
        await refreshAdminData();
      }
    } catch {
      showAlert('Failed to initialize admin sanctum.', 'error');
    }
  }

  // --- Form Submissions ---
  setupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearBoxError(setupErrorEl);
    const username = document.getElementById('setup-username').value.trim();
    const password = document.getElementById('setup-password').value;
    try {
      const data = await apiJson('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      state.hasAdmins = true;
      state.authenticated = true;
      state.admin = data.admin;
      setupForm.reset();
      switchAuthView();
      await refreshAdminData();
      showAlert('First admin forged. Welcome to Olympus.');
    } catch (err) {
      showBoxError(setupErrorEl, err.message);
    }
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearBoxError(loginErrorEl);
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    try {
      const data = await apiJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      state.authenticated = true;
      state.admin = data.admin;
      loginForm.reset();
      switchAuthView();
      await refreshAdminData();
    } catch (err) {
      showBoxError(loginErrorEl, err.message);
    }
  });

  logoutBtn.addEventListener('click', async () => {
    try {
      await apiJson('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    state.authenticated = false;
    state.admin = null;
    switchAuthView();
  });

  teamForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = teamNameInput.value.trim();
    if (!name) return;

    const fd = new FormData();
    fd.append('name', name);
    fd.append('owner_name', teamOwnerInput.value.trim());
    fd.append('manager_name', teamManagerInput.value.trim());
    fd.append('marquee_player', teamMarqueeInput.value.trim());
    if (teamLogoInput.files && teamLogoInput.files[0]) {
      fd.append('logo', teamLogoInput.files[0]);
    }

    try {
      await apiFormData('POST', '/api/admin/teams', fd);
      teamForm.reset();
      showAlert('Team enlisted.');
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  playerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const teamId = playerTeamSelect.value;
    const name = playerNameInput.value.trim();
    if (!teamId || !name) return;

    try {
      await apiJson('/api/admin/players', {
        method: 'POST',
        body: JSON.stringify({
          team_id: Number(teamId),
          name,
        }),
      });
      playerForm.reset();
      showAlert('Player added to playing squad.');
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  async function submitGroupAssignment(groupName, selectEl) {
    const teamId = selectEl.value;
    if (!teamId) return showAlert('Please select a team first.', 'error');
    try {
      await apiJson('/api/admin/groups', {
        method: 'POST',
        body: JSON.stringify({
          sport: state.activeFixtureSport,
          group_name: groupName,
          team_id: Number(teamId),
        }),
      });
      showAlert(`Team added to Group ${groupName}.`);
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  }

  groupAForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitGroupAssignment('A', groupATeamSelect);
  });

  groupBForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitGroupAssignment('B', groupBTeamSelect);
  });

  fixtureForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = fixtureEditId.value;
    const sport = state.activeFixtureSport;
    const isBadmintonCompleted = sport === 'badminton' && fixtureStatus.value === 'completed';
    const isCricketCompleted = sport === 'cricket' && fixtureStatus.value === 'completed';
    const isRelay = sport === 'relay-4x100m';

    let sportDataPayload = null;
    if (isRelay) {
      sportDataPayload = { entries: sportDraft.entries };
    } else if (isCricketCompleted) {
      sportDataPayload = { innings: sportDraft.innings };
    } else if (
      sport === 'football' &&
      fixtureStatus.value === 'completed' &&
      fixtureScoreA.value !== '' &&
      fixtureScoreB.value !== '' &&
      Number(fixtureScoreA.value) === Number(fixtureScoreB.value)
    ) {
      sportDataPayload = { penalties: sportDraft.penalties };
    }

    const payload = {
      sport,
      stage: fixtureStage.value,
      match_label: fixtureLabel.value.trim(),
      team_a_id: isRelay ? null : fixtureTeamA.value || null,
      team_b_id: isRelay ? null : fixtureTeamB.value || null,
      status: fixtureStatus.value,
      score_a:
        fixtureStatus.value === 'completed' && !isBadmintonCompleted && !isCricketCompleted && !isRelay
          ? fixtureScoreA.value
          : null,
      score_b:
        fixtureStatus.value === 'completed' && !isBadmintonCompleted && !isCricketCompleted && !isRelay
          ? fixtureScoreB.value
          : null,
      winner_team_id:
        fixtureStatus.value === 'completed' && !isBadmintonCompleted && !isCricketCompleted && !isRelay && fixtureWinner.value
          ? fixtureWinner.value
          : null,
      badminton_data: isBadmintonCompleted ? badmintonDraft : null,
      sport_data: sportDataPayload,
      next_fixture_id: fixtureNextId.value || null,
      next_slot: fixtureNextId.value ? fixtureNextSlot.value : null,
      match_time: fixtureTime.value || null,
    };

    try {
      if (editId) {
        await apiJson(`/api/admin/fixtures/${editId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showAlert('Fixture updated.');
      } else {
        await apiJson('/api/admin/fixtures', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showAlert('Fixture created.');
      }
      resetFixtureForm();
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  genGroupFixturesBtn.addEventListener('click', async () => {
    const existingForSport = state.fixtures.some((f) => f.sport === state.activeFixtureSport);
    let replace = false;
    if (existingForSport) {
      if (
        !confirm(
          `Fixtures already exist for ${getSportLabel(
            state.activeFixtureSport
          )}. Replace them with fresh sequential Group A & B fixtures + Semi-Finals + Final?`
        )
      ) {
        return;
      }
      replace = true;
    }

    try {
      const data = await apiJson('/api/admin/fixtures/generate-bracket', {
        method: 'POST',
        body: JSON.stringify({ sport: state.activeFixtureSport, mode: 'groups', replace }),
      });
      showAlert(`Generated ${data.created} fixtures (Group A & B sequential pairs + Semi-Finals + Final).`);
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  genKnockoutBtn.addEventListener('click', async () => {
    try {
      await apiJson('/api/admin/fixtures/generate-bracket', {
        method: 'POST',
        body: JSON.stringify({ sport: state.activeFixtureSport, mode: 'knockout' }),
      });
      showAlert('Generated linked Semi-Final 1, Semi-Final 2 -> Final bracket.');
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  announcementForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const sport = announcementSport.value;
    const text = announcementText.value.trim();
    const file = announcementVideo.files && announcementVideo.files[0];

    if (!text && !file) {
      return showAlert('Please enter decree text or choose a video file.', 'error');
    }

    const formData = new FormData();
    formData.append('sport', sport);
    formData.append('text', text);
    if (file) formData.append('video', file);

    announcementSubmitBtn.disabled = true;
    announcementProgressFill.style.width = '0%';
    announcementProgressLabel.textContent = 'Starting upload...';
    if (file) announcementProgressWrap.classList.add('is-visible');

    try {
      await uploadWithProgress('POST', '/api/admin/announcements', formData, {
        wrap: announcementProgressWrap,
        fill: announcementProgressFill,
        label: announcementProgressLabel,
      });
      state.activeAnnouncementSport = sport;
      announcementForm.reset();
      announcementSport.value = sport;
      showAlert(`Decree published to ${getSportLabel(sport)}.`);
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    } finally {
      announcementSubmitBtn.disabled = false;
      announcementProgressWrap.classList.remove('is-visible');
    }
  });

  subtitleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const subtitle = subtitleInput.value.trim();
    try {
      await apiJson('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ subtitle }),
      });
      showAlert('Header subtitle updated.');
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmNew = document.getElementById('confirm-new-password').value;

    if (newPassword !== confirmNew) {
      return showAlert('New passwords do not match.', 'error');
    }

    try {
      await apiJson('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      passwordForm.reset();
      showAlert('Password updated.');
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  addAdminForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('new-admin-username').value.trim();
    const password = document.getElementById('new-admin-password').value;
    try {
      await apiJson('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      addAdminForm.reset();
      showAlert('New admin inducted.');
      await refreshAdminData();
    } catch (err) {
      showAlert(err.message, 'error');
    }
  });

  syncFixtureWinnerSelect();
  init();
})();
