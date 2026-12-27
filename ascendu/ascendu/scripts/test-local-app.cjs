const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

// Run against a full-preview Vite server and the local demo Firebase emulators.
// Supply an existing Playwright installation without changing app dependencies.
const { chromium, webkit } = require(process.env.LUMORA_PLAYWRIGHT_PATH || 'playwright');
const origin = 'http://127.0.0.1:5197';
const allowed = new Set([5197, 9099, 8080, 5001, 9199].map(port => `127.0.0.1:${port}`));

async function run() {
  const browser = process.env.LUMORA_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'msedge' });
  const errors = [];
  const failedRequests = [];
  const fontErrors = [];
  let diagnosticPage;
  let phase = 'signup';
  const username = `qa_${randomBytes(5).toString('hex')}`;
  try {
    const context = await browser.newContext({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
    // Block every external origin without intercepting the allowed local
    // Firestore streaming requests, which WebKit cannot reliably replay.
    await context.route(url => !allowed.has(url.host) || url.pathname.startsWith('/__/auth/'), route => route.abort());
    const page = await context.newPage();
    diagnosticPage = page;
    const screenshotDirectory = process.env.LUMORA_QA_SCREENSHOTS;
    if (screenshotDirectory) mkdirSync(screenshotDirectory, {recursive:true});
    const capture = async name => {
      if (screenshotDirectory) await page.screenshot({path:path.join(screenshotDirectory, name + '.png'), animations:'disabled'});
    };
    page.on('pageerror', error => errors.push({
      phase,
      message:error.message.split('?')[0],
      localFirestoreTransport: error.message.includes('127.0.0.1:8080/google.firestore.v1.Firestore/') && error.message.includes('due to access control checks'),
    }));
    page.on('requestfailed', request => {
      const url = new URL(request.url());
      if (url.host === '127.0.0.1:8080') failedRequests.push({phase,path:url.pathname,reason:request.failure()?.errorText});
    });
    page.on('console', message => {
      if (/failed to decode downloaded font|OTS parsing error/i.test(message.text())) fontErrors.push(message.text());
    });
    page.setDefaultTimeout(12000);
    const button = (name, exact = true) => page.getByRole('button', { name, exact });
    const measure = async locator => locator.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const center = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return { top: rect.top, bottom: rect.bottom, hit: element.contains(center) };
    });
    const check = (name, condition) => {
      console.log(`${condition ? 'PASS' : 'FAIL'} ${name}`);
      assert.ok(condition, name);
    };
    const menu = async name => {
      await button(/^Menu/, false).click();
      await button(name, false).click();
    };

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    const demo = await page.evaluate(async () => {
      const { auth } = await import('/src/firebase.js');
      return {project: auth.app.options.projectId, host: auth.emulatorConfig?.host, port: auth.emulatorConfig?.port};
    });
    assert.deepEqual(demo, {project:'demo-lumora-preview', host:'127.0.0.1', port:9099}, 'test must use isolated Firebase Auth');
    // The emulator-only warning overlays the welcome action on mobile.
    await page.addStyleTag({ content: '.firebase-emulator-warning{pointer-events:none!important}' });
    await button('I already have an account').click();
    await button('Create an account').click();
    await page.getByRole('heading',{name:'Create your Lumora account'}).waitFor();
    await button('Continue with email').click();
    await page.getByLabel('Email address').fill(`${username}@lumora.test`);
    await button('Continue').click();
    await page.getByRole('heading',{name:'Create a password'}).waitFor();
    await button('Edit email address').click();
    assert.equal(await page.getByLabel('Email address').inputValue(), `${username}@lumora.test`);
    await button('Continue').click();
    await page.getByLabel('Password',{exact:true}).fill('local-only-test-123!');
    await button('Show password').click();
    assert.equal(await page.getByLabel('Password',{exact:true}).getAttribute('type'),'text');
    await button('Hide password').click();
    await button('Create account').click();
    await page.getByRole('slider',{name:'Age',exact:true}).press('Enter');
    await button('Continue').click();
    const usernameField = page.getByPlaceholder('Username', { exact: true });
    await usernameField.waitFor();
    await page.waitForTimeout(400);
    await usernameField.fill(username);
    assert.equal(await usernameField.inputValue(),username);
    await button('Continue to Lumora').click();
    await page.locator('.lumora-mode-picker button').first().waitFor();
    await capture('01-focus');
    console.log('PASS local email signup, eligibility, username claim and dashboard');

    phase = 'mobile focus and menu';
    const modeControl = page.locator('.lumora-mode-picker .lm-disclosure-trigger');
    const subjectControl = page.locator('.lumora-subject-picker .lm-disclosure-trigger');
    const artwork = page.locator('.lumora-learner-stage');
    const insetStyle = await page.addStyleTag({content: ':root{--lumora-safe-top:62px;--lumora-safe-bottom:34px} .firebase-emulator-warning{display:none!important}'});
    for (const [width,height,top,bottom] of [[320,568,20,0],[375,667,20,0],[390,844,47,34],[402,874,62,34],[430,932,59,34]]) {
      await page.setViewportSize({width,height});
      await insetStyle.evaluate((el,values)=>{el.textContent=':root{--lumora-safe-top:'+values[0]+'px;--lumora-safe-bottom:'+values[1]+'px} .firebase-emulator-warning{display:none!important}'},[top,bottom]);
      for (const [label,selector] of [['Stopwatch',/Stopwatch Count up/],['Timer',/Timer Count down/],['Pomodoro',/Pomodoro Focus in timed rounds/]]) {
        await modeControl.click();
        await button(selector).click();
        await page.waitForTimeout(240);
        const rects = await page.evaluate(()=>{
          const bounds = selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,left:r.left,right:r.right};};
          return {header:bounds('.sg-main-header'),action:bounds('.sg-plant-btn'),art:bounds('.lumora-learner-stage'),overflow:document.documentElement.scrollWidth>innerWidth};
        });
        check(label+' fits '+width+'x'+height+' safe-area layout',rects.header.top>=top-1&&rects.action.bottom<=height-bottom+1&&rects.action.height>=44&&rects.art.height>=120&&!rects.overflow);
        if(label==='Timer')await capture('focus-timer-'+width);
      }
    }
    await page.setViewportSize({width:402,height:874});
    await insetStyle.evaluate(el=>{el.textContent=':root{--lumora-safe-top:62px;--lumora-safe-bottom:34px} .firebase-emulator-warning{display:none!important}'});
    await modeControl.click();
    await button(/Stopwatch Count up/).click();
    await page.waitForTimeout(250);
    await capture('focus-stopwatch-402');
    const closedArtHeight=(await artwork.boundingBox()).height;
    await modeControl.click();
    await page.waitForTimeout(250);
    check('mode selector opens without resizing the character',Math.abs((await artwork.boundingBox()).height-closedArtHeight)<1);
    await capture('focus-modes-expanded');
    await subjectControl.click();
    await page.waitForTimeout(250);
    check('only one selector opens at a time', await modeControl.getAttribute('aria-expanded')==='false'&&await subjectControl.getAttribute('aria-expanded')==='true');
    check('subject selector opens without resizing the character',Math.abs((await artwork.boundingBox()).height-closedArtHeight)<1);
    await capture('focus-subjects-expanded');
    await button('Add subject').click();
    await page.getByLabel('Name',{exact:true}).fill('Chemistry');
    await page.getByRole('dialog').getByRole('button',{name:'Add subject',exact:true}).click();
    await button('Options for Chemistry').click();
    await button('Edit Chemistry').click();
    await page.getByLabel('Name',{exact:true}).fill('Biology');
    await button('Save changes').click();
    await button('Remove Biology').waitFor();
    await button('Remove Biology').click();
    await button('Keep subject').click();
    await button('Remove Biology').click();
    await page.getByRole('dialog').getByRole('button',{name:'Remove subject',exact:true}).click();
    await button('Options for Biology').waitFor({state:'detached'});
    await page.keyboard.press('Escape');
    check('subject add, edit, delete cancellation and confirmed deletion',await subjectControl.getAttribute('aria-expanded')==='false');
    await page.locator('.lumora-toast').waitFor({state:'hidden',timeout:6000});
    await button(/^Menu/,false).click();
    await page.waitForTimeout(250);
    check('menu destination icons are function-specific',await page.locator('.sg-main-menu-sheet .lm-menu-icon').count()>=10);
    await capture('focus-menu');
    await button(/Account Sign-in, audio and preferences/,false).click();
    await button(/Subscriptions/,false).click();
    await page.getByRole('heading',{name:'Lumora Premium'}).waitFor();
    await capture('subscriptions');
    await button(/Back/).click();
    await button('Close menu').click();
    await page.locator('#lumora-header-coins').click();
    await page.getByRole('dialog').getByText('Your coin balance').waitFor();
    await capture('coin-rewards');
    await button('Close coins').click();
    console.log('PASS current subscription and coin-reward panels remain accessible');
    await button(/^Menu/,false).click();
    await button(/View .* study profile/,false).click();
    await page.locator('.sg-profile-dialog').waitFor();
    await capture('study-profile');
    await button('Close profile').click();
    await button(/^Menu/,false).click();
    await button(/Customisation/,false).click();
    await button(/Skins Growth looks and unlocks/,false).click();
    await page.locator('.sg-shop-sheet').waitFor();
    await capture('skin-shop');
    await page.getByRole('tab',{name:'Backgrounds'}).click();
    await page.locator('.sg-background-shop').waitFor();
    await capture('background-shop');
    const previewButtons=page.locator('.sg-background-thumb');
    const previewCount=await previewButtons.count();
    check('background catalogue is available',previewCount>0);
    for(let index=0;index<previewCount;index++){
      await previewButtons.nth(index).click();
      await page.locator('.sg-background-preview-panel').waitFor();
      const panel=await page.locator('.sg-background-preview-panel').boundingBox();
      check('background preview fits phone '+(index+1),panel.x>=0&&panel.x+panel.width<=402.5&&panel.y>=0&&panel.y+panel.height<=874);
      await button('Cancel').click();
    }
    await button('Done').click();
    await insetStyle.evaluate(el=>el.remove());

    phase = 'planner';
    await menu(/Planner/);
    await button('Add task', false).click();
    check('empty task cannot be submitted', await button('Add').isDisabled());
    await page.getByLabel('Task title').fill('QA discarded draft');
    await page.getByLabel('Task due date').click();
    const calendar = page.getByRole('dialog', { name: 'Task due date' });
    const finalDay = calendar.locator('.sg-task-calendar-day[data-outside="false"]').last();
    const card = await page.locator('.sg-task-card').boundingBox();
    const beforeScroll = await finalDay.boundingBox();
    check('calendar fits inside the task card without clipping', beforeScroll.y + beforeScroll.height <= card.y + card.height);
    await finalDay.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const dateHit = await measure(finalDay);
    check('last day of task calendar is actionable', dateHit.hit);
    if (dateHit.hit) await finalDay.click();
    else await calendar.locator('.sg-task-calendar-day[data-outside="false"]').first().click();
    await page.getByLabel('Task recurrence').click();
    await page.getByRole('option', { name: /Weekly/ }).click();
    await button('Cancel').click();
    await button('Add task', false).click();
    check('cancel clears title', await page.getByLabel('Task title').inputValue() === '');
    check('cancel clears due date', (await page.getByLabel('Task due date').innerText()).includes('Due Date'));
    check('cancel clears recurrence', /recurring/i.test(await page.getByLabel('Task recurrence').innerText()));

    await page.getByLabel('Task title').fill('QA task');
    await page.getByLabel('Task recurrence').click();
    await page.getByRole('option', { name: /Weekly/ }).click();
    await button('Add').click();
    const task = page.locator('.sg-task-row').filter({ has: page.getByRole('button', {name: /Mark QA task/}) });
    await task.waitFor();
    await menu(/Focus/);
    const deadlines = page.getByRole('region', {name:'Due soon'});
    await deadlines.getByText('QA task', {exact:true}).waitFor();
    assert.equal(await deadlines.locator('time').textContent(), 'Today');
    await deadlines.getByRole('button', {name:'View Planner'}).click();
    await button('Edit QA task').click();
    await page.getByLabel('Edit task recurrence').click();
    await page.getByRole('option', { name: /Not recurring/ }).click();
    await button('Save').click();
    await page.getByLabel('Edit task recurrence').waitFor({ state: 'detached' });
    check('clearing weekly recurrence removes the badge immediately', !/Weekly|Daily/.test(await task.innerText()));
    await button('Edit QA task').click();
    await page.getByLabel('Edit task recurrence').click();
    await page.getByRole('option', { name: /Daily/ }).click();
    await button('Save').click();
    await page.getByLabel('Edit task recurrence').waitFor({ state: 'detached' });
    await button('Edit QA task').click();
    await page.getByLabel('Edit task recurrence').click();
    await page.getByRole('option', { name: /Not recurring/ }).click();
    await button('Save').click();
    await page.getByLabel('Edit task recurrence').waitFor({ state: 'detached' });
    check('clearing daily recurrence removes the badge immediately', !/Daily/.test(await task.innerText()));
    phase = 'reload';
    await page.reload({waitUntil: 'domcontentloaded'});
    await page.addStyleTag({ content: '.firebase-emulator-warning{pointer-events:none!important}' });
    await page.locator('.lumora-mode-picker button').first().waitFor();
    await menu(/Planner/);
    await task.waitFor();
    check('cleared recurrence stays cleared after reload', !/Daily|Weekly/.test(await task.innerText()));
    phase = 'completed tasks';
    await button('Mark QA task complete', false).click();
    check('task editing is locked while completion is pending', await button('Edit QA task').isDisabled());
    await task.waitFor({ state: 'detached' });
    const completed = button('Completed');
    check('completed task view exists', await completed.count() === 1);
    await completed.click();
    await page.getByText('QA task', {exact: true}).waitFor();
    await button('Mark QA task incomplete').click();
    await button('Upcoming').click();
    await task.waitFor();
    await button('Mark QA task complete', false).click();
    await task.waitFor({ state: 'detached' });
    await completed.click();
    await button('Edit QA task').click();
    await button('Delete task').click();
    await button('Cancel deletion').click();
    await task.waitFor();
    await button('Delete task').click();
    await button('Confirm deletion').click();
    await task.waitFor({ state: 'detached' });
    console.log('PASS completed task reopen and explicit confirmed deletion');

    if (process.argv.includes('--phase1')) {
      phase = 'recurrence rollover';
      const books = String.fromCodePoint(0x1F4DA);
      const mammoth = String.fromCodePoint(0x1F9A3);
      const titles = { Daily: `QA Daily ${books}${mammoth}`, Weekly: 'QA Weekly', Monthly: 'QA Monthly' };
      const active = title => button(`Mark ${title} complete`, false);
      const done = title => button(`Mark ${title} incomplete`);
      const moveDate = async (month, day) => {
        await page.clock.setFixedTime(new Date(2026, month - 1, day, 12));
        await page.evaluate(() => {
          window.dispatchEvent(new Event('focus'));
          document.dispatchEvent(new Event('visibilitychange'));
        });
      };
      await moveDate(1, 31);
      await button('Upcoming').click();
      for (const [recurrence, title] of Object.entries(titles)) {
        await button('Add task', false).click();
        await page.getByLabel('Task title').fill(title);
        await page.getByLabel('Task recurrence').click();
        await page.getByRole('option', { name: new RegExp(recurrence) }).click();
        await button('Add').click();
        await active(title).waitFor();
        if (recurrence === 'Daily') {
          const row = page.locator('.sg-task-row').filter({ has: active(title) });
          const picture = row.locator(`.sg-task-title img[alt="${books}"]`);
          await picture.waitFor();
          await page.waitForFunction(alt => Array.from(document.querySelectorAll('.sg-task-title img')).some(img => img.alt === alt && img.complete && img.naturalWidth > 0), books);
          await row.locator('.sg-task-title').getByRole('img', { name: mammoth }).waitFor();
          check('bundled emoji and native fallback render alongside user text', await row.locator('.sg-task-title span[role="img"]').innerText() === mammoth);
        }
        await active(title).click();
        await active(title).waitFor({state:'detached'});
      }
      await button('Completed').click();
      for (const title of Object.values(titles)) await done(title).waitFor();
      check('all recurring tasks stay completed on their occurrence date', await page.locator('.sg-task-row').count() === 3);
      await moveDate(2, 1);
      await done(titles.Daily).waitFor({state:'detached'});
      await done(titles.Weekly).waitFor();
      await done(titles.Monthly).waitFor();
      await button('Upcoming').click();
      await active(titles.Daily).waitFor();
      await moveDate(2, 7);
      await active(titles.Weekly).waitFor();
      check('weekly reopens on the seventh day, monthly stays completed', await active(titles.Monthly).count() === 0);
      await moveDate(2, 28);
      await active(titles.Monthly).waitFor();
      await active(titles.Monthly).click();
      await active(titles.Monthly).waitFor({state:'detached'});
      await moveDate(3, 30);
      check('monthly recurrence waits for the original day after February', await active(titles.Monthly).count() === 0);
      await moveDate(3, 31);
      await active(titles.Monthly).waitFor();
      await capture('02-recurring-planner');
      phase = 'reload';
      await page.reload({waitUntil:'domcontentloaded'});
      await page.addStyleTag({content:'.firebase-emulator-warning{pointer-events:none!important}'});
      await page.locator('.lumora-mode-picker button').first().waitFor();
      await menu(/Planner/);
      for (const title of Object.values(titles)) await active(title).waitFor();
      check('rollover survives reload without duplicate task rows', await page.locator('.sg-task-row').count() === 3);
      await page.clock.setFixedTime(new Date());
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      for (const title of Object.values(titles)) {
        await button(`Edit ${title}`).click();
        await button('Delete task').click();
        await button('Confirm deletion').click();
        await active(title).waitFor({state:'detached'});
      }
    }
    phase = 'assessment';
    const assessmentCard = page.locator('.sg-assessment-summary');
    await assessmentCard.waitFor();
    if (await assessmentCard.getAttribute('aria-expanded') === 'false') await assessmentCard.click();
    await button('Add assessment', false).click();
    const assessment = page.getByRole('dialog', {name: 'Add assessment'});
    await assessment.getByRole('button', {name:'Save', exact:true}).click();
    await assessment.getByRole('alert').waitFor();
    await assessment.getByLabel('Assessment name').fill('QA assessment');
    await assessment.getByLabel('Assessment date').click();
    const lastAssessmentDay = page.getByRole('dialog', {name:'Assessment date'}).locator('.sg-task-calendar-day[data-outside="false"]').last();
    await lastAssessmentDay.click();
    const dateLabel = await assessment.getByLabel('Assessment date').innerText();
    await assessment.getByRole('button', {name:'Save', exact:true}).click();
    await assessment.waitFor({state:'detached'});
    if (await assessmentCard.getAttribute('aria-expanded') === 'false') await assessmentCard.click();
    await button('Edit QA assessment').click();
    const editAssessment = page.getByRole('dialog', {name:'Edit assessment'});
    check('assessment date is retained', await editAssessment.getByLabel('Assessment date').innerText() === dateLabel);
    page.once('dialog', dialog => dialog.accept());
    await editAssessment.getByRole('button', {name:'Delete', exact:true}).click();
    await editAssessment.waitFor({state:'detached'});
    if (await assessmentCard.getAttribute('aria-expanded') === 'false') await assessmentCard.click();
    await button('Edit QA assessment').waitFor({state:'detached'});
    console.log('PASS assessment validation, late-month date creation, edit and deletion');

    phase = 'focus';
    await menu(/Focus Timer and study session/);
    const modePicker = page.locator('.lumora-mode-picker button').first();
    await modePicker.click();
    await button(/Timer Count down/).click();
    await button('Start Learning').click();
    await button(/Pause/).click();
    await button(/Resume/).click();
    await button('End session').click();
    const shortDialog = page.getByRole('alertdialog', {name:'End this session?'});
    await shortDialog.waitFor();
    const checkShortDialog = async width => {
      const card = await shortDialog.boundingBox();
      const keep = await button('Keep studying').boundingBox();
      const discard = await button('Discard session').boundingBox();
      check('short-session confirmation fits the ' + width + 'px screen',
        card.x >= 0 && card.x + card.width <= width && keep.height >= 48 && discard.height >= 48 &&
        discard.y >= keep.y + keep.height);
    };
    await checkShortDialog(402);
    await capture('03-short-session-confirmation');
    await page.setViewportSize({width:320,height:640});
    await checkShortDialog(320);
    await capture('03-short-session-320');
    await page.setViewportSize({width:402,height:874});
    await button('Keep studying').focus();
    await page.keyboard.press('Shift+Tab');
    check('short-session dialog traps reverse keyboard focus', await button('Discard session').evaluate(element => element === document.activeElement));
    await page.keyboard.press('Tab');
    check('short-session dialog traps forward keyboard focus', await button('Keep studying').evaluate(element => element === document.activeElement));
    await page.keyboard.press('Escape');
    await shortDialog.waitFor({state:'detached'});
    await button('End session').click();
    await button('Keep studying').click();
    await button('End session').click();
    await button('Discard session').click();
    await page.getByText(/at least 5 minutes of focus time is required/).waitFor();
    console.log('PASS short Timer start, pause, resume and rejection');
    await modePicker.click();
    await button(/Pomodoro Focus in timed rounds/).click();
    await button('Start Pomodoro').click();
    await button('Finish focus').click();
    await button('Discard session').click();
    await page.getByText(/at least 5 minutes of focus time is required/).waitFor();
    console.log('PASS short Pomodoro start and rejection');
    await modePicker.click();
    await button(/Stopwatch Count up/).click();
    // Simulate five minutes of study by starting the page clock in the past,
    // then restoring the real time before the save reaches the demo backend.
    await page.clock.setFixedTime(new Date(Date.now() - 310000));
    await button('Start Learning').click();
    await page.clock.setFixedTime(new Date());
    await button('End session').click();
    await page.getByText('Growth saved!').waitFor();
    await button('Back to Focus').click();
    console.log('PASS valid Stopwatch session saved through local callable');

    if (process.argv.includes('--phase1')) {
      phase = 'session outbox';
      const queue = () => page.evaluate(async () => {
        const { auth } = await import('/src/firebase.js');
        const { pendingStudy } = await import('/src/iosStudyStore.js');
        return pendingStudy(auth.currentUser.uid);
      });
      // Poll asynchronously in the test runner. Playwright's waitForFunction
      // treats an async predicate's Promise as truthy before its value resolves.
      const waitForQueue = async count => {
        for (let attempt = 0; attempt < 120; attempt++) {
          if ((await queue()).length === count) return;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        assert.equal((await queue()).length, count, 'Expected durable pending study record count');
      };
      const documents = 'http://127.0.0.1:8080/v1/projects/demo-lumora-preview/databases/(default)/documents';
      const readDocument = async path => {
        const response = await fetch(`${documents}/${path}`, {headers:{Authorization:'Bearer owner'}});
        assert.ok(response.ok, `Read local test document ${path}`);
        return (await response.json()).fields;
      };
      // Badge rewards are credited by a separate asynchronous wallet call.
      // Subtract only the recorded badge rewards when checking session coins.
      const badgeRewards = {first_tree:25, first_5h_day:50, streak_7:50, streak_30:100, all_subjects:50, trees_100:100, first_decor:25, night_owl:25, early_bird:25};
      const wallet = async () => {
        const prefs = await readDocument(`prefs/${username}`);
        const coins = Number(prefs.coins.integerValue);
        const badges = (prefs.badges?.arrayValue?.values || []).map(value => value.stringValue);
        const rewarded = badges.reduce((sum, badge) => {
          assert.ok(Object.hasOwn(badgeRewards, badge), `Unknown badge reward: ${badge}`);
          return sum + badgeRewards[badge];
        }, 0);
        return {coins, badges, sessionCoins:coins - rewarded};
      };
      const checkWallet = async (label, expected) => {
        const observed = await wallet();
        if (observed.sessionCoins !== expected) console.log('Wallet diagnostic:', JSON.stringify({expected, ...observed}));
        check(label, observed.sessionCoins === expected);
      };
      const savedSessions = async () => (await readDocument(`history/${username}`)).sessions.arrayValue.values.map(value => ({
        id:value.mapValue.fields.sessionId.stringValue,
        seconds:Number(value.mapValue.fields.secs.integerValue),
      }));
      await waitForQueue(0);
      const originalCoins = (await wallet()).sessionCoins;
      check('baseline confirmed study history', (await savedSessions()).length === 1);
      let failMode = 'unavailable';
      let injectedFailures = 0;
      let committedLostResponse = false;
      const saveTrace = [];
      const saveMatch = url => url.hostname === '127.0.0.1' && url.port === '5001' && url.pathname.endsWith('/saveLaunchSession');
      const traceResponse = async response => {
        if (response.request().method() !== 'POST' || !saveMatch(new URL(response.url()))) return;
        const id = response.request().postDataJSON()?.data?.entry?.sessionId;
        const payload = await response.json().catch(() => null);
        saveTrace.push({id, status:response.status(), acknowledged:payload?.result?.entry?.sessionId, duplicate:payload?.result?.alreadySaved, error:payload?.error?.status});
      };
      page.on('response', traceResponse);
      const failResponse = route => route.fulfill({
        status:503,
        headers:{'access-control-allow-origin':origin, 'content-type':'application/json'},
        body:JSON.stringify({error:{status:'UNAVAILABLE', message:'Injected local QA outage'}}),
      });
      await page.route(saveMatch, async route => {
        if (route.request().method() !== 'POST' || failMode === 'pass') return route.fallback();
        if (failMode === 'lost-response') {
          if (!committedLostResponse) {
            const response = await route.fetch();
            assert.ok(response.ok(), 'local callable committed before simulated connection failure');
            const result = await response.json();
            saveTrace.push({id:route.request().postDataJSON()?.data?.entry?.sessionId, lostCommit:result.result?.entry?.sessionId});
            committedLostResponse = true;
          }
        }
        injectedFailures++;
        await failResponse(route);
      });
      const base = Date.now();
      const finishStopwatch = async (startOffset, seconds) => {
        if (await modePicker.isVisible()) {
          await modePicker.click();
          await button(/Stopwatch Count up/).click();
        }
        await page.clock.setFixedTime(new Date(base + startOffset * 1000));
        await button('Start Learning').click();
        await page.clock.setFixedTime(new Date(base + (startOffset + seconds) * 1000));
        await button('End session').click();
        await page.getByText(/Saved on this device.*coins pending sync/).waitFor();
        if (seconds === 370) await capture('04-session-pending-sync');
        await button('Back to Focus').click();
      };
      // Two non-overlapping completed sessions preceding the baseline session.
      await finishStopwatch(-1200, 370);
      await waitForQueue(1);
      const first = (await queue())[0].entry;
      for (let attempt = 0; injectedFailures === 0 && attempt < 50; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
      check('503 preserves the completed 370-second study session', first.secs === 370 && injectedFailures > 0);
      await checkWallet('unconfirmed study does not mint session coins', originalCoins);
      phase = 'reload';
      await page.reload({waitUntil:'domcontentloaded'});
      await page.addStyleTag({content:'.firebase-emulator-warning{pointer-events:none!important}'});
      await page.locator('.lumora-mode-picker button').first().waitFor();
      await waitForQueue(1);
      check('first failed session survives page reload', (await queue())[0].entry.sessionId === first.sessionId);
      phase = 'session outbox';
      await finishStopwatch(-800, 320);
      await waitForQueue(2);
      const savedQueue = await queue();
      check('new session retains the first pending session by stable ID', savedQueue.some(row => row.entry.sessionId === first.sessionId && row.entry.secs === 370));
      check('second pending session is distinct and exactly 320 seconds', savedQueue.some(row => row.entry.sessionId !== first.sessionId && row.entry.secs === 320));
      await page.clock.setFixedTime(new Date());
      await checkWallet('both failed uploads retain the original backend session coin balance', originalCoins);
      check('failed uploads do not create backend history records', (await savedSessions()).length === 1);
      if (process.argv.includes('--account-tabs')) {
        phase = 'account switch with pending sessions';
        const originalUid = await page.evaluate(async () => (await import('/src/firebase.js')).auth.currentUser.uid);
        const signOut = async () => {
          await button(/^Menu/, false).click();
          await button('Sign out').click();
          const confirmation = page.getByRole('alertdialog', {name:'Sign out of Lumora?'});
          await confirmation.getByRole('button', {name:'Sign out'}).click();
          await button(/^Continue with email/).waitFor();
        };
        await signOut();
        const otherUsername = username + '_b';
        await button('Create an account').click();
        await button('Continue with email').click();
        await page.getByLabel('Email address').fill(`${otherUsername}@lumora.test`);
        await button('Continue').click();
        await page.getByLabel('Password',{exact:true}).fill('local-only-test-123!');
        await button('Create account').click();
        await page.getByRole('slider',{name:'Age',exact:true}).press('Enter');
        await button('Continue').click();
        await page.getByPlaceholder('Username', {exact:true}).fill(otherUsername);
        await button('Continue to Lumora').click();
        await modePicker.waitFor();
        await waitForQueue(0);
        const readOriginalQueue = () => page.evaluate(async uid => (await import('/src/iosStudyStore.js')).pendingStudy(uid), originalUid);
        check('a second signed-in account cannot see the first account’s pending sessions', (await queue()).length === 0);
        await modePicker.click();
        await button(/Stopwatch Count up/).click();
        await button('Start Learning').click();
        await button('End session').click();
        await button('Discard session').click();
        await modePicker.waitFor();
        check('studying in the second account preserves the first account’s pending session IDs', (await readOriginalQueue()).map(row => row.entry.sessionId).sort().join(',') === savedQueue.map(row => row.entry.sessionId).sort().join(','));
        await signOut();
        await button(/^Continue with email.*Last used/).click();
        await page.getByLabel('Username or email').fill(`${username}@lumora.test`);
        await page.getByLabel('Password').fill('local-only-test-123!');
        await button('Sign in').click();
        await modePicker.waitFor();
        await waitForQueue(2);
        check('original account regains exactly its own pending rows after sign-in', (await queue()).map(row => row.entry.sessionId).sort().join(',') === savedQueue.map(row => row.entry.sessionId).sort().join(','));
        phase = 'session outbox';
      }
      failMode = 'lost-response';
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await waitForQueue(2);
      for (let attempt = 0; !committedLostResponse && attempt < 50; attempt++) await new Promise(resolve => setTimeout(resolve, 100));
      check('retry can lose the response after the server commits', committedLostResponse);
      check('lost response retains both queue records until confirmation', (await queue()).length === 2);
      failMode = 'pass';
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await waitForQueue(0);
      const confirmed = await savedSessions();
      if (confirmed.length !== 3 || !savedQueue.every(row => confirmed.some(entry => entry.id === row.entry.sessionId && entry.seconds === row.entry.secs))) {
        console.log('Replay diagnostic:', JSON.stringify({expected:savedQueue.map(row => ({id:row.entry.sessionId, seconds:row.entry.secs})), confirmed, queued:await queue(), saveTrace}));
      }
      check('retry persists each session once even after lost response', confirmed.length === 3 && new Set(confirmed.map(entry => entry.id)).size === 3 && savedQueue.every(row => confirmed.some(entry => entry.id === row.entry.sessionId && entry.seconds === row.entry.secs)));
      await checkWallet('coins reconcile exactly once for six plus five new minutes', originalCoins + 11);
      await page.unroute(saveMatch);
      page.off('response', traceResponse);
      phase = 'session outbox';
      if (process.argv.includes('--account-tabs')) {
        phase = 'simultaneous tab starts';
        const secondPage = await context.newPage();
        try {
          await secondPage.goto(origin, {waitUntil:'domcontentloaded'});
          await secondPage.addStyleTag({content:'.firebase-emulator-warning{pointer-events:none!important}'});
          for (const tab of [page, secondPage]) {
            const picker = tab.locator('.lumora-mode-picker button').first();
            await picker.waitFor();
            await picker.click();
            await tab.getByRole('button', {name:/Stopwatch Count up/}).click();
          }
          await Promise.all([page, secondPage].map(tab => tab.getByRole('button', {name:'Start Learning', exact:true}).evaluate(element => element.click())));
          const endButton = tab => tab.getByRole('button', {name:'End session', exact:true});
          await Promise.race([page, secondPage].map(tab => endButton(tab).waitFor()));
          const ends = await Promise.all([page, secondPage].map(tab => endButton(tab).isVisible()));
          const winner = ends[0] ? page : secondPage;
          const loser = ends[0] ? secondPage : page;
          await loser.getByRole('button', {name:'Start Learning', exact:true}).waitFor();
          await loser.waitForFunction(() => document.querySelector('.sg-plant-btn')?.disabled);
          check('only one of two simultaneous starts owns the active study clock', ends.filter(Boolean).length === 1 && !await endButton(loser).isVisible());
          await endButton(winner).click();
          await winner.getByRole('button', {name:'Discard session', exact:true}).click();
          await loser.waitForFunction(() => document.querySelector('.sg-plant-btn') && !document.querySelector('.sg-plant-btn').disabled);
          check('discard releases the shared account slot for the other tab', await loser.getByRole('button', {name:'Start Learning', exact:true}).isEnabled());
        } finally { await secondPage.close(); }
      }
    }
    phase = 'stats';
    await menu(/Stats.*Progress and history/);
    await page.locator('.sg-stats-total').waitFor();
    const expectedCount = process.argv.includes('--phase1') ? '3' : '1';
    const expectedMinutes = process.argv.includes('--phase1') ? /16m/ : /5m/;
    await page.waitForFunction(count => document.querySelector('.sg-stats-mini-grid strong')?.textContent === count, expectedCount);
    check('stats shows all confirmed study time and no short sessions', expectedMinutes.test(await page.locator('.sg-stats-total').innerText()));
    await capture('05-stats-confirmed-study');

    phase = 'board';
    await menu(/Leaderboard/);
    await button('Agree and continue').click();
    await page.getByRole('heading',{name:'Global leaderboard'}).waitFor();
    await button('Groups').click();
    await button('Create group').waitFor({timeout:30000});
    check('group creation action has a mobile touch target',(await button('Create group').boundingBox()).height>=44);
    await button('Create group').click();
    const groupCreation = page.getByRole('dialog', { name: 'Create a group' });
    await groupCreation.getByRole('radio', { name: 'Focus Club' }).check();
    check('group name is picked inside the Lumora dialog', await groupCreation.getByRole('radio', { name: 'Focus Club' }).isChecked());
    await page.keyboard.press('Escape');
    await groupCreation.waitFor({ state:'hidden' });
    check('closing the group dialog restores focus to its trigger', await button('Create group').evaluate(element => element === document.activeElement));
    await capture('board');
    console.log('PASS Board available with local callable functions and community terms');

    phase = 'settings';
    await button(/^Menu/, false).click();
    await button(/Account Sign-in, audio and preferences/, false).click();
    await button(/Sound & Audio/, false).click();
    // Chromium's mobile viewport has no physical notch. Override the inset
    // variables to verify layout under the simulated device's usable area.
    await page.addStyleTag({ content: ':root{--lumora-safe-top:62px;--lumora-safe-bottom:34px}' });
    const sound = page.getByRole('dialog', { name: 'Sound & Audio' });
    await sound.waitFor();
    await page.waitForTimeout(200);
    const bounds = await sound.boundingBox();
    check('sound panel fits within simulated safe area', bounds.y >= 62 && bounds.y + bounds.height <= 840);
    await sound.getByRole('button', {name: /sound style/}).first().click();
    const soundOptions = await page.getByRole('listbox', {name: /sound choices/}).boundingBox();
    check('sound options stay inside simulated safe area', soundOptions.y >= 62 && soundOptions.y + soundOptions.height <= 840);
    await page.keyboard.press('Escape');
    await sound.getByRole('checkbox',{name:'Enable sound effects'}).uncheck();
    await sound.getByRole('button',{name:'Save sound settings'}).click();
    await sound.getByText('Saved to your account.').waitFor();
    console.log('PASS sound settings saved to the local test account');
    await button('Close sound settings').click();
    await button(/Privacy & Data/).click();
    const privacy = page.getByRole('dialog', {name:'Privacy and data'});
    const privacyBounds = await privacy.boundingBox();
    check('privacy sheet reserves the top safe area', privacyBounds.y >= 62);
    await privacy.getByRole('button',{name:'Back'}).click();
    await page.waitForFunction(()=>document.activeElement?.id==='lumora-menu-privacy');
    await button(/Suggest an improvement/).click();
    const feedback = page.getByRole('dialog', {name:'Suggest an improvement'});
    const feedbackBounds = await feedback.boundingBox();
    check('feedback panel fits within simulated safe area', feedbackBounds.y >= 62 && feedbackBounds.y + feedbackBounds.height <= 840);
    await button('Back to Account').click();
    await page.waitForFunction(()=>document.activeElement?.id==='lumora-menu-feedback');
    await button('Close menu').click();
    if (process.argv.includes('--large-list')) {
      const now = Date.now();
      const database = 'projects/demo-lumora-preview/databases/(default)';
      const writes = Array.from({length:201}, (_, index) => ({update:{
        name:`${database}/documents/tasks/${username}/items/qa_archive_${index}`,
        fields:{
          title:{stringValue:index===200?'QA beyond archived':`QA archived ${index}`},
          completed:{booleanValue:index<200},
          order:{integerValue:String(index)},
          createdAtMs:{integerValue:String(now)},
          updatedAtMs:{integerValue:String(now)},
        },
      }}));
      const seed = await fetch(`http://127.0.0.1:8080/v1/${database}/documents:commit`, {
        method:'POST', headers:{Authorization:'Bearer owner','Content-Type':'application/json'}, body:JSON.stringify({writes}),
      });
      assert.ok(seed.ok, 'seed only the current synthetic account in the demo emulator');
      phase = 'reload';
      await page.reload({waitUntil:'domcontentloaded'});
      await page.addStyleTag({content:'.firebase-emulator-warning{pointer-events:none!important}'});
      await page.locator('.lumora-mode-picker button').first().waitFor();
      await menu(/Planner/);
      await button('Mark QA beyond archived complete').waitFor();
      check('active task beyond 200 older completed tasks is visible', await button('Mark QA beyond archived complete').isVisible());
      await button('Completed').click();
      check('the completed view exposes all 200 archived records', await page.locator('.sg-task-row').count() === 200);
      check('the previously deleted task remains absent after reload', await button('Mark QA task incomplete').count() === 0);
    }
    // Windows WebKit reports canceled emulator streams as access-control
    // errors when the page reloads. Require matching local cancellation evidence
    // and successful persistence after reload; all other page errors fail.
    const reloadTransportErrors = errors.filter(error => process.env.LUMORA_BROWSER === 'webkit' && error.phase === 'reload' && error.localFirestoreTransport &&
      failedRequests.some(request => request.phase === 'reload' && request.reason === 'Load request cancelled' && error.message.endsWith(request.path)));
    assert.deepEqual(errors.filter(error => !reloadTransportErrors.includes(error)), [], 'no unhandled app errors');
    if (reloadTransportErrors.length) console.log(`WARN WebKit reported ${reloadTransportErrors.length} local Firestore stream errors during hard reload; saved data and subsequent operations were verified.`);
    if (failedRequests.some(request => request.reason === 'Send failed since rewinding of the data stream failed')) console.log('WARN WebKit local Firestore streams retried after data-stream rewind failures.');
    assert.deepEqual(fontErrors, [], 'no font decoding or parsing errors');
    console.log('PASS no other unhandled browser errors');
  } catch (error) {
    console.log('Failed phase:', phase);
    if (diagnosticPage && process.env.LUMORA_QA_SCREENSHOTS) {
      await diagnosticPage.screenshot({path:path.join(process.env.LUMORA_QA_SCREENSHOTS, 'failure.png'), animations:'disabled'}).catch(() => {});
      console.log('Failure status:', (await diagnosticPage.locator('body').innerText().catch(() => '')).slice(-1300));
    }
    throw error;
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error.message); process.exitCode = 1; });
