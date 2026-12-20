const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

// Run against a full-preview Vite server and the local demo Firebase emulators.
// Supply an existing Playwright installation without changing app dependencies.
const { chromium, webkit } = require(process.env.LUMORA_PLAYWRIGHT_PATH || 'playwright');
const origin = 'http://127.0.0.1:5197';
const allowed = new Set([5197, 9099, 8080, 5001, 9199].map(port => `127.0.0.1:${port}`));

async function run() {
  const browser = process.env.LUMORA_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'msedge' });
  const errors = [];
  const failedRequests = [];
  let phase = 'signup';
  const username = `qa_${randomBytes(5).toString('hex')}`;
  try {
    const context = await browser.newContext({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
    // Block every external origin without intercepting the allowed local
    // Firestore streaming requests, which WebKit cannot reliably replay.
    await context.route(url => !allowed.has(url.host) || url.pathname.startsWith('/__/auth/'), route => route.abort());
    const page = await context.newPage();
    page.on('pageerror', error => errors.push({
      phase,
      message:error.message.split('?')[0],
      localFirestoreTransport: error.message.includes('127.0.0.1:8080/google.firestore.v1.Firestore/') && error.message.includes('due to access control checks'),
    }));
    page.on('requestfailed', request => {
      const url = new URL(request.url());
      if (url.host === '127.0.0.1:8080') failedRequests.push({phase,path:url.pathname,reason:request.failure()?.errorText});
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
    await button(/New with email/, false).click();
    await page.getByLabel('Email address').fill(`${username}@lumora.test`);
    await page.locator('input[type=password]').fill('local-only-test-123!');
    await button('Create email account').click();
    await page.locator('input[type=date]').fill('2000-01-01');
    await button('Continue').click();
    await page.getByPlaceholder('Username', { exact: true }).fill(username);
    await button('Continue to Lumora').click();
    await page.locator('.lumora-mode-picker button').first().waitFor();
    console.log('PASS local email signup, eligibility, username claim and dashboard');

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
    await page.getByText(/at least 5 minutes of focus time is required/).waitFor();
    console.log('PASS short Timer start, pause, resume and rejection');
    await modePicker.click();
    await button(/Pomodoro Focus in timed rounds/).click();
    await button('Start Pomodoro').click();
    await button('Finish now').click();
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

    phase = 'stats';
    await menu(/Stats.*Progress and history/);
    await page.locator('.sg-stats-total').waitFor();
    await page.waitForFunction(() => document.querySelector('.sg-stats-mini-grid strong')?.textContent === '1');
    check('stats shows the saved focus session and no short sessions', /5m/.test(await page.locator('.sg-stats-total').innerText()));

    phase = 'board';
    await menu(/Board/);
    await button('Agree and continue').click();
    await button('Create group').waitFor();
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
    const privacy = page.getByRole('dialog', {name:'Privacy Policy'});
    const privacyBounds = await privacy.boundingBox();
    check('privacy sheet reserves the top safe area', privacyBounds.y >= 62);
    await privacy.getByRole('button',{name:'Back'}).click();
    await button(/Suggest an improvement/).click();
    const feedback = page.getByRole('dialog', {name:'Suggest an improvement'});
    const feedbackBounds = await feedback.boundingBox();
    check('feedback panel fits within simulated safe area', feedbackBounds.y >= 62 && feedbackBounds.y + feedbackBounds.height <= 840);
    await button('Close feedback').click();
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
    console.log('PASS no other unhandled browser errors');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error.message); process.exitCode = 1; });
