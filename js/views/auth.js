import { ui, config, isOffline } from '../store.js';
import { ic, esc, logo, av, socialLinks } from '../ui.js';

/** Teams / People switch at the top of the sign-in and sign-up forms. `page` is 'login' or 'signup'. */
export const sideToggle = (side, page) => `<nav class="sidetog" aria-label="Account type">
  <a href="#/people/${page}" ${side === 'people' ? 'aria-current="page"' : ''}>${ic('user', 15)} People</a>
  <a href="#/teams/${page}" ${side === 'teams' ? 'aria-current="page"' : ''}>${ic('building', 15)} Teams</a></nav>`;

/** Left-hand illustration pane, shared by sign-in, sign-up and verification. */
export function artPane(side) {
  const p = side === 'people';
  return `<section class="auth-art ${p ? 'people' : 'teams'}">
      <div class="ring" style="width:520px;height:520px;right:-180px;top:-160px"></div>
      <div class="ring" style="width:340px;height:340px;right:-90px;top:-70px"></div>
      <div>${logo}
        <h1>${p ? 'Give 30 minutes.<br><em>Get a real gift.</em>' : 'Gifts that book<br><em>the right meetings.</em>'}</h1>
        <p>${p ? 'Companies that want your eyes on their product send you something good. Book a short demo and the gift ships after.'
               : 'Define who you want to reach, pick a gift for each tier, and fill your calendar with demos that fit.'}</p>
      </div>
      <div class="stack" aria-hidden="true">
        ${p ? `
        <div class="gcard" style="left:0;top:50px;transform:rotate(-6deg)"><div class="ic" style="background:#ECE7FE;color:#7A5AF8">${ic('book-2')}</div><b>Kindle Paperwhite</b><div class="muted" style="font-size:12px">Lattice Cloud · 25 min</div></div>
        <div class="gcard" style="left:180px;top:0;transform:rotate(4deg)"><div class="ic" style="background:#E2F0FB;color:#1F6FAE">${ic('headphones')}</div><b>Sony WH-1000XM6</b><div class="muted" style="font-size:12px">Northwind · 30 min</div><div style="margin-top:10px"><span class="pill g">${ic('check', 13)} Booked Tue 10 AM</span></div></div>`
        : `
        <div class="gcard" style="left:0;top:10px;width:270px"><div class="eyebrow" style="margin-bottom:6px">This month</div><div style="font-family:var(--serif);font-size:36px">14 demos</div><div style="font-size:12px;color:var(--green)">${ic('trending-up', 14)} 58% accept rate vs. 3% cold email</div></div>
        <div class="gcard" style="left:240px;top:110px;transform:rotate(3deg)"><div style="display:flex;gap:10px;align-items:center">${av('Daniel Wu')}<div><b style="font-size:13px">Daniel Wu accepted</b><div class="muted" style="font-size:12px">Tue 10 AM · Sony XM6</div></div></div></div>`}
      </div>
    </section>`;
}


/** Forgot-password panel: step 1 asks for the email, step 2 for the code and a new password. */
function forgotView(side) {
  const p = side === 'people', f = ui.forgot, two = f.step === 2;
  return `<div class="auth">
    ${artPane(side)}
    <section class="auth-form"><form class="inner" data-form="${two ? 'resetpw' : 'forgot'}" novalidate>
      ${sideToggle(side, 'login')}
      <h2>${two ? 'Check your email' : 'Reset your password'}</h2>
      <p class="muted">${two ? `If <b>${esc(f.email)}</b> has an account, we sent a 6-digit code. It expires in 15 minutes.` : 'Enter your email and we will send you a code.'}</p>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:26px">
        ${two ? `<div class="field"><label for="rp-code">6-digit code</label><input id="rp-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"></div>
          <div class="field"><label for="rp-pw">New password</label><input id="rp-pw" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>`
        : `<div class="field"><label for="rp-email">${p ? 'Email' : 'Work email'}</label><input id="rp-email" name="email" type="email" autocomplete="email" value="${esc(f.email)}"></div>`}
        ${f.err ? `<p class="err" role="alert">${ic('alert-circle', 16)} ${esc(f.err)}</p>` : ''}
        <button type="submit" class="btn ${p ? 'sky' : 'dark'} block" ${f.busy ? 'disabled' : ''}>${two ? 'Set new password' : 'Send code'} ${ic('arrow-right')}</button>
      </div>
      <p class="muted" style="margin-top:28px;font-size:13px">${two ? '<a href="#" data-act="forgotresend" style="color:var(--ink);font-weight:500">Send a new code</a> · ' : ''}<a href="#" data-act="forgotback" style="color:var(--ink);font-weight:500">Back to sign in</a></p>
    </form></section>
  </div>`;
}

export function authView(side) {
  const p = side === 'people';
  if (ui.forgot) return forgotView(side);
  return `<div class="auth">
    ${artPane(side)}

    <section class="auth-form"><form class="inner" data-form="login" novalidate>
      ${sideToggle(side, 'login')}
      <h2>${p ? 'Welcome back' : 'Sign in to your workspace'}</h2>
      <p class="muted">${p ? 'See the gifts waiting for you.' : 'Pick up where your team left off.'}</p>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:26px">
        <div class="field"><label for="lg-email">${p ? 'Email' : 'Work email'}</label>
          <input id="lg-email" name="email" type="email" autocomplete="email" placeholder="${p ? 'you@company.com' : 'you@yourcompany.com'}"></div>
        <div class="field"><label for="lg-pw" style="display:flex;justify-content:space-between">Password <a class="muted" style="font-weight:400;cursor:pointer" href="#" data-act="forgot">Forgot?</a></label>
          <input id="lg-pw" name="password" type="password" autocomplete="current-password"></div>
        ${ui.loginError ? `<p class="err" role="alert">${ic('alert-circle', 16)} ${ui.loginError}</p>` : ''}
        <button type="submit" class="btn ${p ? 'sky' : 'dark'} block">Sign in ${ic('arrow-right')}</button>
      </div>
      <p class="muted" style="margin-top:28px;font-size:13px">${p ? 'New here? <a href="#/people/signup" style="color:var(--ink);font-weight:500">Create an account</a>'
                                                                   : 'No workspace yet? <a href="#/teams/signup" style="color:var(--ink);font-weight:500">Create a workspace</a>'}</p>
      <p class="muted" style="margin-top:22px;font-size:12px;line-height:1.8"><a href="#/legal/about" style="color:inherit">About Us</a> · <a href="#/legal/team" style="color:inherit">About the Team</a> · <a href="#/legal/contact" style="color:inherit">Contact Us</a> · <a href="#/legal/terms" style="color:inherit">Terms</a> · <a href="#/legal/privacy" style="color:inherit">Privacy</a><br>${socialLinks}</p>
    </form></section>
  </div>`;
}
