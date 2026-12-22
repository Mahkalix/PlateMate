// Browser wiring test with an in-memory API fixture. Does not prove PostgreSQL or Auth0 connectivity.
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const figma = process.env.PM_FIGMA === '1';
const mobileWidth = figma ? 393 : 390;
const origin = 'http://127.0.0.1:4197';
let profile = null, loggedIn = false, booking = null, shared = false, failure = false;
let exportRequests = 0, deleteRequests = 0, logoutRequests = 0, financialOperationPending = true;
let bookingRejectionGate, bookingConflict = false;
let reviewQuery, bookingAttempts = 0;
let emptyCatalogue = false;
let publicCatalogueFailure = false;
let paginatedCatalogue = false;
let explorerDate;
let explorerExtraFilters;
let explorerCuisine;
let isHost = false, table = {}, published = null;
let hostApplication = null, stripeOnboardingRequests = 0;
let mealDraft = null;
let publishedDraftId = null, losePublicationResponse = true, publicationCount = 0;
let submittedFeedback = null, reportCount = 0;
let payoutRequested = false;
let payoutAvailableCents = 6375;
let walletRefreshCount = 0;
let checkoutRequests = [], checkoutPaid = false;
let hostRequestsScenario = false, guestPaymentRequests = 0;
let reviewNeedsPayment = false;
let hostPayoutsEnabled = true;
let browser, web, ws;
const hostId = '11111111-1111-4111-8111-111111111111';
const messages = [{ id: '1', senderId: hostId, body: 'Bonjour, bienvenue à ma table.', createdAt: new Date().toISOString(),readAt:null }];
const contextId = '22222222-2222-4222-8222-222222222222';
const slotId = '33333333-3333-4333-8333-333333333333';
const bookingId = '44444444-4444-4444-8444-444444444444';
const startsAt = new Date(Date.now() + 86400000).toISOString();
const pendingHostRequest = '88888888-8888-4888-8888-888888888881';
const pastHostSlot = '77777777-7777-4777-8777-777777777779';
const hostRequests = [
  {id:pendingHostRequest,slotId,contextTitle:'Repas publié',counterpartName:'Alex',startsAt,partySize:2,status:'pending',amountCents:0,paymentIntentStatus:'none'},
  {id:'88888888-8888-4888-8888-888888888882',slotId,contextTitle:'Repas publié',counterpartName:'Sacha',startsAt,partySize:2,status:'accepted',amountCents:0,paymentIntentStatus:'simulated'},
  {id:'88888888-8888-4888-8888-888888888883',slotId:pastHostSlot,contextTitle:'Repas hôte passé',counterpartName:'Léa',startsAt:new Date(Date.now()-86400000).toISOString(),partySize:1,status:'accepted',amountCents:500,paymentIntentStatus:'none'},
];
const walletBookings = Array.from({length:8},(_,index) => ({ id: index === 0 ? bookingId : `44444444-4444-4444-8444-${String(index).padStart(12,'0')}`, slotId:`55555555-5555-4555-8555-${String(index).padStart(12,'0')}`,contextTitle:`Table de test ${index+1}`, startsAt:new Date(Date.now()-index*86400000).toISOString(),partySize:2,status:index === 7 ? 'cancelled' : 'completed' }));
const walletStates = ['pending','transferred','paid','paid','pending','pending','paid'];
const card = { hostId, contextId, contextTitle: 'Repas de test', firstName: 'Camille', publicInterests:['Jazz'], city: 'Grenoble', kind: 'dîner', ambience: 'calme', contributionCents: 500,
  mealsHosted: 8, supportedDiets: ['végétarien'], reviewCount: 6, averageRating: 4.5,
  reviewAverages: {cuisine:4.7, welcome:4, ambience:5},
  slots: [{ id: slotId, startsAt, remainingPlaces: 4 },
    { id: 'later', startsAt: new Date(Date.now()+172800000).toISOString(), remainingPlaces: 1 },
    { id: 'full', startsAt, remainingPlaces: 0 }] };
const examples = [
  ['Amina', 'Nuit libanaise', '25', '', ['Photo', 'Jazz', 'Voyages']],
  ['Troy', 'American Night', '27', '3', ['Rock', 'Skate', 'Cinéma']],
  ['Jean-Marc', 'La French Touch', '28', '4', ['Jardin', 'Vélo', 'Polar']],
  ['Usain', 'Nuit Caraïbes', '26', '2', ['Danse', 'Voile', 'Soul']],
].map(([firstName, contextTitle, portrait, cover, publicInterests], index) => ({
  hostId, firstName, publicInterests, demo: true, city: 'Grenoble',
  contextId: 'def10000-0000-4000-8000-00000000000' + (index + 1),
  contextTitle,
  coverImage: '/home/BackgroundImage' + cover + '.webp',
  portrait: '/home/Image' + portrait + '.webp',
}));
const catalogue = [...examples, {...card, coverImage: null}, ...['La dolce vita', 'Escale à Goa', 'Viva México', 'Table d’Asie'].map((contextTitle, i) => ({
  ...examples[[2,3,1,0][i]], contextId: 'sample-' + i, contextTitle, coverImage: '/explorer/' + ['e5554', 'fa324', 'c06a3', 'b34b8'][i] + '.png',
}))];
const backend = createServer(async (req, res) => {
  const url = new URL(req.url, origin), route = url.pathname;
  const send = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
  let raw = ''; for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  if (route === '/auth/login') { loggedIn = true; res.writeHead(303, { Location: origin + '/', 'Set-Cookie': 'refresh=fixture; HttpOnly; SameSite=Strict; Path=/auth/refresh' }).end(); return; }
  if (route === '/auth/refresh') return send(loggedIn && req.headers.cookie?.includes('refresh=fixture') ? { accessToken: 'fixture-token', userId: 'fixture-user' } : { error: 'unauthorized' }, loggedIn && req.headers.cookie?.includes('refresh=fixture') ? 200 : 401);
  if (failure) return send({ error: 'api_unavailable' }, 503);
  if (route === '/public/explorer') {
    if (publicCatalogueFailure) return send({error:'api_unavailable'},503);
    const items = emptyCatalogue ? [] : catalogue.filter(item => item.demo);
    const limit = Number(url.searchParams.get('limit'));
    return send({items:items.slice(0,limit),total:items.length,nextOffset:items.length > limit ? limit : null});
  }
  if (route === '/auth/logout') logoutRequests++;
  if (req.headers.authorization !== 'Bearer fixture-token' || !loggedIn) return send({ error: 'unauthorized' }, 401);
  if (route === '/me/export' && req.method === 'GET') {
    exportRequests++;
    return send({ id:'fixture-user', email:'test@example.invalid', profile });
  }
  if (route === '/me/account' && req.method === 'DELETE') {
    deleteRequests++;
    assert.deepEqual(body, { confirm:true });
    if (financialOperationPending) return send({ error:'financial_operation_pending' },409);
    loggedIn = false;
    res.writeHead(204, { 'Set-Cookie':'refresh=; Max-Age=0; Path=/auth/refresh' }).end();
    return;
  }
  const hostRequest = hostRequests.find(request=>route===`/bookings/${request.id}/status`);
  if(hostRequest && req.method==='PATCH') { hostRequest.status=body.status;return send(hostRequest); }
  if(hostRequests.some(request=>route===`/bookings/${request.id}/shared-allergies`)) return send({allergies:null});
  if (route === '/auth/logout') { loggedIn = false; res.writeHead(204).end(); return; }
  if (route === '/me') return send({ id: 'fixture-user', email: 'test@example.invalid' });
  if (route === '/me/profile') { if (req.method === 'PUT') profile = body; return send(profile ? {profile,badges:{completeness:100,...(req.method === 'GET' ? {isVerified:true} : {})}}:{profile:null}); }
  if (route === '/me/account-summary') return send({ isHost, memberSince: '2026-03-16T12:00:00Z', email: 'test@example.invalid', hostsMet: 0, guestsMet: 0, mealsHosted: 0, mealsAttended: 0, cuisinesDiscovered: 0, averageRating: null });
  if (route === '/me/host') { isHost = true; return send({ hostId }, 201); }
  if (route === '/me/host-application') { if(req.method === 'PUT') hostApplication={details:body.details,step:body.step,submittedAt:null}; return send({application:hostApplication}); }
  if (route === '/me/host-application/submit') { assert.equal(body.acceptTerms,true); assert.equal(body.acceptCharter,true); isHost=true; hostApplication={details:body.details,step:3,submittedAt:hostApplication?.submittedAt || new Date().toISOString()}; Object.assign(profile,{firstName:body.details.firstName,lastName:body.details.lastName,city:body.details.city,languages:body.details.languages,description:body.details.description}); table={...table,languages:body.details.languages,additionalInformation:body.details.additionalInformation}; return send({application:hostApplication}); }
  if (route === '/me/host/onboarding') { assert.equal(body.returnTo,'application'); stripeOnboardingRequests++; return send({url:'https://unexpected.example.invalid/onboarding'}); }
  if (route === '/me/table') { if (req.method === 'PUT') table = body; return send({ table }); }
  if (route === `/me/bookings/${bookingId}/aftermeal`) return send({
    title: 'Repas de test', startsAt: new Date(Date.now()-3600000).toISOString(), partySize: 1, hostId, hostName: 'Camille', slotId,
    paymentRequired: reviewNeedsPayment, canReview: !reviewNeedsPayment && !submittedFeedback, rating: submittedFeedback?.rating || null, comment: submittedFeedback?.comment || null, feedback: submittedFeedback,
  });
  if (route === `/me/slots/${slotId}/aftermeal`) return send({ title: 'Repas de test',startsAt:new Date(Date.now()-3600000).toISOString(),confirmedGuests:4,attendedGuests:4,reservations:4,reviewsReceived:submittedFeedback ? 1 : 0,netCents:8500 });
  if (route === `/bookings/${bookingId}/feedback`) { submittedFeedback=body; return send({ id:bookingId,published:true },201); }
  if (route === `/me/slots/${slotId}/report`) { reportCount++; return send({ id:'fixture-report' },201); }
  if (route === '/me/meal-drafts') return send({ items: mealDraft ? [{ id: mealDraft.id, title: mealDraft.payload.title, updatedAt: new Date().toISOString(), revision: mealDraft.revision }] : [] });
  const draftMatch = route.match(/^\/me\/meal-drafts\/([^/]+)(\/publish)?$/);
  if (draftMatch) {
    if (draftMatch[2]) {
      if (!mealDraft && publishedDraftId === draftMatch[1]) return send({ id: contextId }, 201);
      published = { slotId, title: mealDraft.payload.title, startsAt: body.slots[0].startsAt, capacity: body.slots[0].capacity, confirmedPlaces: 0, pendingRequests: 0 };
      card.menu = mealDraft.payload.details.menu;
      card.coverImage = mealDraft.payload.details.cover;
      card.mealDescription = mealDraft.payload.details.description;
      publishedDraftId = mealDraft.id;
      publicationCount++;
      mealDraft = null;
      if (losePublicationResponse) { losePublicationResponse = false; return send({ error: 'internal_error' }, 503); }
      return send({ id: contextId }, 201);
    }
    if (req.method === 'PUT') { mealDraft = { id: draftMatch[1], payload: body.payload, revision: (mealDraft?.revision || 0) + 1 }; return send({ id: mealDraft.id, revision: mealDraft.revision }); }
    return mealDraft ? send(mealDraft) : send({ error: 'not_found' }, 404);
  }
  if (route === '/conversations') return send({ items: [{ peerId: hostId, firstName: 'Camille', preview: messages.at(-1).body, latestAt:messages.at(-1).createdAt, hasReceived:messages.some(message=>message.senderId===hostId), hasSent:messages.some(message=>message.senderId==='fixture-user') }] });
  if(route === `/conversations/${hostId}/read`) { let updated=0; for(const message of messages) if(message.senderId===hostId && BigInt(message.id)<=BigInt(body.through) && !message.readAt) { message.readAt=new Date().toISOString();updated++; } return send({updated}); }
  if (route === `/conversations/${hostId}/messages`) {
    if (req.method === 'POST') { const message = { id: String(messages.length + 1), senderId: 'fixture-user', body: body.body, createdAt: new Date().toISOString() }; messages.push(message); return send({ id: message.id }, 201); }
    return send({ items: messages, peer:{firstName:'Camille',isVerified:true}, meal:{bookingId,title:card.contextTitle,startsAt,partySize:2,status:'accepted',paymentStatus:'none',amountCents:0,isHost:false} });
  }
  if (route === '/me/wallet') return send({ balanceCents: 2575 + (checkoutPaid ? 2550 : 0), entries: [{ kind: 'credit', cents: 2575, reference: 'test-topup', createdAt: new Date().toISOString() },...(checkoutPaid ? [{kind:'credit',cents:2550,reference:'checkout-topup',createdAt:new Date().toISOString()}] : [])] });
  if (route === '/me/wallet/checkout') {
    checkoutRequests.push(body);
    if(checkoutRequests.length === 1) return send({status:'open',url:'https://unexpected.example.invalid/checkout'},201);
    checkoutPaid=true; return send({status:'complete'},201);
  }
  if (route.startsWith('/me/wallet/checkouts/')) return send({amountCents:2550,credited:checkoutPaid});
  if (route === '/me/host/settlements') return send({ items: [...walletBookings.slice(0,7).map((b,index) => ({ bookingId:b.id,cents:6375,state:walletStates[index] })),{bookingId:'66666666-6666-4666-8666-666666666666',sourceBookingId:bookingId,kind:'tip',cents:200,state:'pending'}] });
  if (route === '/me/host/payout-account') return send({ configured: true, payoutsEnabled: hostPayoutsEnabled, availableCents: payoutRequested ? 0 : payoutAvailableCents, bank: { country: 'FR', last4: '4821', holder: 'Camille' } });
  if (route === '/me/host/settlements/refresh') { walletRefreshCount++; return send({ queued:true },202); }
  if (route === '/me/host/payouts') { const queuedCents=payoutRequested ? 0 : 6375; payoutRequested=true; return send({ queuedCents },202); }
  if (route === `/profiles/${hostId}/reviews`) {
    reviewQuery = Object.fromEntries(url.searchParams);
    const offset = Number(reviewQuery.offset);
    const items = Array.from({length:offset ? 2 : 4}, (_,i)=>({
      authorFirstName:'Invité '+(offset+i+1), rating:reviewQuery.sort==='lowest'?3:5, createdAt:new Date(Date.now()-86400000*(i+1)).toISOString(),comment:'Un bon moment à table.'
    }));
    return send({items, nextOffset:offset?null:4});
  }
  if (route === `/me/slots/${slotId}/guests`) return send(hostRequestsScenario ? { guests:hostRequests.filter(request=>request.slotId===slotId && ['accepted','completed'].includes(request.status)).map(request=>({firstName:request.counterpartName,partySize:request.partySize})),pendingRequests:hostRequests.filter(request=>request.slotId===slotId&&request.status==='pending').length } : { guests: [{ firstName: 'Alex', partySize: 2 }], pendingRequests: 1 });
  if (route === '/me/contexts') { published = { slotId, title: body.title, startsAt: body.slots[0].startsAt, capacity: body.slots[0].capacity, confirmedPlaces: 0, pendingRequests: 0 }; return send({ id: contextId }, 201); }
  if (route === '/explorer') {
    explorerDate = url.searchParams.get('date');
    explorerCuisine = url.searchParams.get('cuisine');
    explorerExtraFilters = { diet: url.searchParams.get('diet'), language: url.searchParams.get('language') };
    if (paginatedCatalogue) {
      const firstPage = url.searchParams.get('offset') === '0';
      const limit = Number(url.searchParams.get('limit'));
      return send({
        items: firstPage ? catalogue.slice(0, limit) : [{ ...card, contextTitle: 'Repas page suivante' }],
        total: limit + 1,
        nextOffset: firstPage ? limit : null,
      });
    }
    return send({ items: profile && !emptyCatalogue ? [card] : [], total: profile && !emptyCatalogue ? 1 : 0, nextOffset: null });
  }
  if (route === `/profiles/${hostId}/contexts/${contextId}`) return send(card);
  if (route === `/profiles/${hostId}/contexts/${examples[0].contextId}`) return send({
    ...examples[0], kind:'Cuisine libanaise', ambience:'Conviviale', languages:['français','arabe'],
    slots: [], menu: ['Taboulé au persil et à la menthe', 'Kebbé, crudités et sauce au yaourt', 'Flan à la fleur d’oranger'].map((title, i) => ({
      title, course: ['starter','main','dessert'][i], allergens: [],
    })),
  });
  if (route === '/bookings' && req.method === 'POST') {
    bookingAttempts++;
    if (bookingConflict) return send({error:'slot_full'},409);
    if (bookingRejectionGate) {
      await bookingRejectionGate;
      return send({error:'temporarily_unavailable'}, 503);
    }
    assert.equal(body.slotId, slotId);
    booking = { id: bookingId, slotId, contextId, hostId, hostFirstName: 'Camille', hostLastInitial: 'D',hostRating:4.8,hostMealsHosted:3,hostPublicInterests:['randonnée'], status: 'pending', partySize: body.partySize,amountCents:500,paymentIntentStatus:'none', title: card.contextTitle, contextTitle: card.contextTitle, counterpartName: 'Camille', startsAt };
    return send(booking, 201);
  }
  if(route === `/bookings/${bookingId}/payment-intent`) { guestPaymentRequests++;booking.paymentIntentStatus='paid';return send({paymentIntentStatus:'paid'}); }
  if (route === `/bookings/${bookingId}/status`) { booking.status = body.status;if(body.status==='cancelled') { booking.cancelledBy='guest';if(booking.paymentIntentStatus==='paid') {booking.paymentIntentStatus='refunded';booking.refundedCents=booking.amountCents;} } return send(booking); }
  if (route === `/bookings/${bookingId}/allergy-consent`) { if (req.method === 'PUT') shared = body.consent; return send({ consent: shared ? { allergies: [] } : null }); }
  if (route === '/me/meals' && url.searchParams.get('view')==='guest' && booking?.status==='accepted' && Date.parse(booking.startsAt)<Date.now()) {
    return send({isHost,sections:{upcoming:[],past:[booking],cancelled:[]},limit:50,offset:0});
  }
  if (route === '/me/meals') return send(hostRequestsScenario && url.searchParams.get('view')==='host' ? {isHost,sections:{upcoming:[{...published,confirmedPlaces:hostRequests.filter(request=>request.slotId===slotId&&request.status==='accepted').reduce((total,request)=>total+request.partySize,0)}],past:[{slotId:pastHostSlot,title:'Repas hôte passé',startsAt:hostRequests[2].startsAt,capacity:4,confirmedPlaces:1}],cancelled:[]},limit:50,offset:0} : { isHost, sections: { upcoming: url.searchParams.get('view') === 'host' ? (published ? [published] : []) : booking && booking.status !== 'cancelled' ? [booking] : [], past: [], cancelled: booking?.status === 'cancelled' ? [booking] : [] }, limit: 50, offset: 0 });
  if (route === '/me/bookings') return send({ items: url.searchParams.get('view') === 'host' ? isHost ? hostRequestsScenario ? hostRequests : walletBookings.map((item,index) => index === 0 && walletRefreshCount ? {...item,contextTitle:'Table de test 1 actualisée'} : item) : [] : booking ? [booking] : [] });
  send({ error: 'not_found' }, 404);
});

(async () => {
  await new Promise((resolve, reject) => { backend.once('error', reject); backend.listen(4198, '127.0.0.1', resolve); });
  web = spawn(process.execPath, ['server.mjs'], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, PORT: '4197', API_UPSTREAM: 'http://127.0.0.1:4198' }, windowsHide: true, stdio: 'ignore' });
  let ready = false, lastError;
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(origin)).ok) { ready = true; break; } } catch (e) { lastError = e; }
    if (web.exitCode !== null) throw Error('Frontend server exited. Check port 4197.');
    await wait(100);
  }
  if (!ready) throw Error(`Local server unreachable: ${lastError?.cause?.code || lastError?.message}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-connected-'));
  browser = spawn(process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome'), ['--headless=new','--disable-gpu',...(process.env.GITHUB_ACTIONS === 'true' ? ['--no-sandbox'] : []),'--no-first-run','--remote-debugging-port=0',`--user-data-dir=${dir}`,origin], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let browserLog = '';
  browser.stderr.on('data', chunk => { browserLog = (browserLog + chunk.toString()).slice(-4000); });
  let launchError; browser.on('error', e => { launchError = e; });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; !fs.existsSync(portFile) && i < 100; i++) { if (launchError) throw launchError; await wait(100); }
  if (!fs.existsSync(portFile)) throw Error(`Chrome did not start (exit ${browser.exitCode}). Check CHROME_PATH. ${browserLog}`);
  const targetList = `http://127.0.0.1:${parseInt(fs.readFileSync(portFile, 'utf8'))}/json/list`;
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    const targets = await (await fetch(targetList)).json();
    page = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!page) await wait(100);
  }
  if (!page) throw Error('Browser started without a page target.');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0; const pending = new Map();
  ws.onmessage = event => { const message = JSON.parse(event.data); pending.get(message.id)?.(message); pending.delete(message.id); };
  const cmd = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq, timeout = setTimeout(() => { pending.delete(id); reject(Error(`Timeout: ${method}`)); }, method === 'Page.captureScreenshot' ? 30000 : 10000);
    pending.set(id, message => { clearTimeout(timeout); message.error ? reject(Error(message.error.message)) : resolve(message.result); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  if (figma) await cmd('Emulation.setScrollbarsHidden', { hidden: true });
  const ev = async expression => { const result = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description); return result.result.value; };
  const until = async expression => { for (let i = 0; i < 100; i++) { if (await ev(`Boolean(document.body && (${expression}))`)) return; await wait(50); } throw Error(`Condition failed: ${expression}`); };
  const go = hash => cmd('Page.navigate', { url: origin + '/#/' + hash });
  const captureAudit = async name => {
    await until('document.readyState === "complete"');
    await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const widths = ['home', 'a-propos'].includes(name)
      ? [1600, 1200, 820, 1440, 320, mobileWidth] : [1440, 320, mobileWidth];
    for (const width of widths) {
      const narrowMobile = width === 320;
      await cmd('Emulation.setDeviceMetricsOverride',{width,height:narrowMobile ? 680 : 1000,deviceScaleFactor:narrowMobile ? 2 : 1,mobile:narrowMobile});
      await ev('document.fonts.ready.then(() => true)');
      await ev('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      await ev('[...document.images].forEach(image => image.loading="eager")');
      await until('[...document.images].every(image => image.complete && image.naturalWidth > 0)');
      if (narrowMobile || figma) assert.equal(await ev('document.documentElement.clientWidth'),width,name + ' viewport');
      assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0,name + ' at ' + width);
      if (name === 'home') {
        const cards = await ev(`[...document.querySelectorAll(".pm-featured .pm-table-card")]
          .filter(card => card.offsetWidth).map(card => card.getBoundingClientRect().toJSON())`);
        assert.equal(cards.length, width > 980 ? 5 : 3);
        if (width > 980) {
          assert.ok(cards[0].top > cards[1].top && cards[1].top > cards[2].top && cards[2].top < cards[3].top && cards[3].top < cards[4].top);
          assert.ok(cards.slice(1).every((card, i) => card.left < cards[i].right));
        } else if (width <= 650) {
          assert.ok(cards[0].top === cards[2].top && cards[0].right > cards[1].left);
          assert.equal(await ev('document.querySelectorAll(".pm-trust > span")[1].getBoundingClientRect().top >= document.querySelector(".pm-trust > span").getBoundingClientRect().bottom'),true);
        }
        assert.equal(await ev(`(() => {
          const button = document.querySelector('.pm-steps__action a');
          const style = getComputedStyle(button);
          return button.hash === '#/explorer' && style.backgroundColor === 'rgb(209, 46, 49)' && style.color === 'rgb(255, 255, 255)';
        })()`),true, 'solid red Explorer link at ' + width);
      }
      if (name === 'a-propos') {
        const rows = await ev(`[...document.querySelectorAll('.pm-about__people article')].reduce((rows, person) => {
          rows[person.offsetTop] = (rows[person.offsetTop] || 0) + 1;
          return rows;
        }, {})`);
        assert.deepEqual(Object.values(rows),width >= 1300 ? [4,2] : width >= 900 ? [3,3] : [2,2,2]);
        assert.equal(await ev('document.querySelector(".pm-about__support a").getAttribute("href")'), 'mailto:weareplatemate@gmail.com');
        assert.equal(await ev('Boolean(document.querySelector(".pm-about__support a").getClientRects().length)'), true);
      }
      if (narrowMobile || ![1440, mobileWidth].includes(width)) continue;
      if (['explorer-public-live', 'explorer-connected-live'].includes(name)) {
        await until('!!document.querySelector(".pm-suggestions__grid a.pm-table-card")');
        await ev('[...document.querySelectorAll(".pm-suggestions__grid img")].forEach(i => i.loading="eager")');
        await until('[...document.querySelectorAll(".pm-suggestions__grid img")].every(i => i.complete && i.naturalWidth > 0)');
        const cards = await ev(`[...document.querySelectorAll(".pm-suggestions__grid a.pm-table-card")].map(card => {
          const poster = card.querySelector(".pm-table-card__poster").getBoundingClientRect();
          const details = card.querySelector(".pm-table-card__mobile-details").getBoundingClientRect();
          const {width, height} = card.getBoundingClientRect();
          return { href: card.getAttribute("href"), ratio: height / width,
            posterRatio: poster.height / poster.width,
            mobileLayout: details.width > 0 && details.left >= poster.right };
        })`);
        assert.ok(cards.length);
        const pageSize = name === 'explorer-public-live' ? 4 : 8;
        assert.equal(cards.length, width === mobileWidth ? pageSize / 2 : pageSize);
        assert.equal(await ev('!!document.querySelector(".pm-explorer__locked")'), name==='explorer-public-live');
        for (const card of cards) {
          assert.ok(name === 'explorer-public-live' ? card.href === '#/connexion' : card.href.startsWith('#/experience/'));
          assert.equal(card.mobileLayout, width === mobileWidth);
          assert.ok(width === mobileWidth ? Math.abs(card.posterRatio - 219 / 182.5) < 0.01 : Math.abs(card.ratio - 427 / 296) < 0.01);
        }
      }
      if(process.env.PM_QA_DIR) {
        fs.mkdirSync(process.env.PM_QA_DIR,{recursive:true});
        const sections = name === 'home' ? ['pm-featured','pm-steps__action'] : name === 'a-propos' ? ['pm-about__team'] : [];
        for (const section of sections) {
          const clip = await ev(`(() => {
            const {x,y,width,height} = document.querySelector('.${section}').getBoundingClientRect();
            return {x, y: y+scrollY, width, height, scale: 1};
          })()`);
          const shot = await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip});
          fs.writeFileSync(path.join(process.env.PM_QA_DIR, section+'-'+width+'.png'),Buffer.from(shot.data,'base64'));
        }
        const svgGeometry=await ev(`[...document.images].filter(image=>image.currentSrc.endsWith('.svg') && image.getBoundingClientRect().width>0).map(image=>({src:new URL(image.currentSrc).pathname,width:image.getBoundingClientRect().width,height:image.getBoundingClientRect().height}))`);
        for(const asset of svgGeometry) {
          const assetPath=path.join(__dirname,'../public',asset.src);
          const root=fs.readFileSync(assetPath,'utf8').match(/<svg\b[^>]*>/)?.[0] || '';
          asset.rootWidth=root.match(/\bwidth="([\d.]+)"/)?.[1];
          asset.rootHeight=root.match(/\bheight="([\d.]+)"/)?.[1];
        }
        fs.writeFileSync(path.join(process.env.PM_QA_DIR,name+'-'+width+'-svg.json'),JSON.stringify(svgGeometry,null,2));
        console.log('Capture',name,width,await ev('document.documentElement.scrollHeight'));
        const layoutSelectors = {
          'creation-empty': '.pm-create > header, .pm-create__layout, .pm-create__section, .pm-create__preview, footer',
          'a-propos': '.pm-about > *, .pm-about__people article, footer',
        };
        if (layoutSelectors[name]) {
          const sections = await ev(`[...document.querySelectorAll(${JSON.stringify(layoutSelectors[name])})].map(element => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { label: element.querySelector('h1,h2')?.textContent?.trim() || element.className,
              x, y: y + window.scrollY, width, height };
          })`);
          fs.writeFileSync(path.join(process.env.PM_QA_DIR, name + '-' + width + '-layout.json'), JSON.stringify(sections, null, 2));
        }
        const {cssContentSize}=await cmd('Page.getLayoutMetrics');
        const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{...cssContentSize,scale:1}});
        fs.writeFileSync(path.join(process.env.PM_QA_DIR,name+'-'+width+'.png'),Buffer.from(shot.data,'base64'));
        if(name === 'home') {
          for(let offset=1000;offset<cssContentSize.height;offset+=1000) {
            await ev(`window.scrollTo(0,${offset})`);
            await wait(100);
            const tile=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
            fs.writeFileSync(path.join(process.env.PM_QA_DIR,name+'-'+width+'-'+offset+'.png'),Buffer.from(tile.data,'base64'));
          }
          await ev('window.scrollTo(0,0)');
        }
      }
    }
  };
  const pressKey = async (key, keyCode, modifiers = 0) => {
    const params = {key, code:key, windowsVirtualKeyCode:keyCode, modifiers};
    await cmd('Input.dispatchKeyEvent', {type:'keyDown', ...params, text:key === 'Enter' ? '\r' : ''});
    await cmd('Input.dispatchKeyEvent', {type:'keyUp', ...params});
  };
  await until('!!document.querySelector(".pm-skip-link")');
  const startUrl = await ev('window.location.href');
  assert.equal(await ev('document.querySelector(".pm-skip-links").getBoundingClientRect().bottom <= 0'), true);
  await pressKey('Tab', 9);
  assert.equal(await ev('document.activeElement.hash'), '#home-nav');
  assert.deepEqual(await ev('[...document.querySelectorAll(".pm-skip-link")].map(link => link.textContent.trim())'),
    ['Menu', 'Contenu', 'Pied de page']);
  await pressKey('Tab', 9);
  assert.equal(await ev('document.activeElement.hash'), '#contenu-principal');
  assert.equal(await ev('document.activeElement.getBoundingClientRect().top >= 0'), true);
  await pressKey('Enter', 13);
  assert.equal(await ev('document.activeElement.id'), 'contenu-principal');
  assert.equal(await ev('window.location.href'), startUrl);
  await pressKey('Tab', 9);
  assert.equal(await ev('document.querySelector("main").contains(document.activeElement)'), true);
  assert.equal(await ev(`document.querySelectorAll('img[alt=""][tabindex]').length`), 0);
  await ev(`document.querySelector('.pm-footer__legal a[href="#/plan-du-site"]').click()`);
  await until('document.querySelector("main h1")?.textContent === "Plan du site"');
  assert.equal(await ev(`!!document.querySelector('main a[href="#/explorer"]')`), true);
  assert.equal(await ev(`!!document.querySelector('main a[href="#/connexion"]')`), true);
  await captureAudit('plan-du-site');
  await ev(`document.querySelector('main a[href="#/mentions-legales"]').click()`);
  await until('document.querySelector("main h1")?.textContent === "Mentions légales"');
  for (const width of [1440,320,mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await ev('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await ev('document.querySelector(".pm-skip-link").focus()');
    await pressKey('Tab', 9);
    await pressKey('Enter', 13);
    assert.equal(await ev('location.hash'), '#/mentions-legales');
    assert.equal(await ev('document.activeElement.id'), 'contenu-principal');
    await pressKey('Tab', 9);
    assert.equal(await ev('document.activeElement.matches("main .pm-history__link")'), true);
    assert.equal(await ev('document.activeElement.getBoundingClientRect().top >= document.querySelector(".pm-header").getBoundingClientRect().bottom'), true, 'Focus below sticky header at ' + width);

    await ev('document.querySelector(".pm-skip-link").focus()');
    assert.equal(await ev(`[...document.querySelectorAll(".pm-skip-link")].every(link => {
      const {top, left, bottom, right} = link.getBoundingClientRect();
      return top >= 0 && left >= 0 && bottom <= innerHeight && right <= document.documentElement.clientWidth;
    })`), true, 'All skip links visible at ' + width);
    assert.equal(await ev('document.activeElement.hash'), '#home-nav');
    await pressKey('Enter', 13);
    assert.equal(await ev('document.activeElement === document.querySelector("#home-nav a")'), true);
    assert.equal(await ev('location.hash'), '#/mentions-legales');
    assert.equal(await ev('document.querySelector(".pm-skip-links").getBoundingClientRect().bottom <= 0'), true);
    if (width <= mobileWidth) {
      assert.equal(await ev('document.querySelector(".pm-menu-toggle").ariaExpanded'), 'true');
      await pressKey('Escape', 27);
      assert.equal(await ev('document.activeElement.matches(".pm-menu-toggle[aria-expanded=false]")'), true);
    }

    await ev('document.querySelector(".pm-skip-link").focus()');
    await pressKey('Tab', 9);
    await pressKey('Tab', 9);
    assert.equal(await ev('document.activeElement.hash'), '#pied-de-page');
    await pressKey('Enter', 13);
    assert.equal(await ev('document.activeElement.id'), 'pied-de-page');
    assert.equal(await ev('location.hash'), '#/mentions-legales');
    await pressKey('Tab', 9);
    assert.equal(await ev('document.activeElement === document.querySelector("footer a")'), true);
    assert.equal(await ev('document.activeElement.getBoundingClientRect().top >= document.querySelector(".pm-header").getBoundingClientRect().bottom && document.activeElement.getBoundingClientRect().bottom <= innerHeight'), true);
  }
  await ev('document.querySelector(".pm-menu-toggle").focus()');
  await pressKey('Enter', 13);
  await until('document.querySelector(".pm-menu-toggle").ariaExpanded === "true"');
  assert.equal(await ev('document.querySelector(".pm-nav__login").getBoundingClientRect().width > 0'), true);
  await pressKey('Escape',27);
  assert.equal(await ev('document.activeElement.matches(".pm-menu-toggle") && document.activeElement.ariaExpanded === "false"'),true);
  await pressKey('Enter',13);
  await pressKey('Tab', 9, 8); // Shift+Tab to the logo
  await pressKey('Tab', 9, 8);
  assert.equal(await ev('document.activeElement.hash'), '#pied-de-page');
  assert.equal(await ev('document.querySelector(".pm-menu-toggle").ariaExpanded'), 'false');
  for (const route of ['', 'a-propos', 'devenir-hote']) {
    await go(route);
    await until('!!document.querySelector("main")');
    if (!route) await until('document.querySelectorAll(".pm-featured .pm-table-card").length === 5');
    await captureAudit(route || 'home');
    if(route === 'devenir-hote') {
      assert.equal(await ev('document.querySelector(".pm-host__play img").getBoundingClientRect().width'),50);
      await ev('document.querySelector(".pm-host__faq summary").click()');
      assert.equal(await ev('document.querySelector(".pm-host__faq details").open'),true);
      await cmd('Runtime.evaluate',{expression:'document.querySelector(".pm-host__video > button").click()',userGesture:true});
      await until('document.querySelector(".pm-host__video video")?.readyState >= 2');
      assert.equal(await ev('document.querySelector(".pm-host__video video").duration > 0'),true);
      await until('document.querySelector(".pm-host__video video").currentTime > 0');
      await ev('document.querySelector(".pm-host__video video").pause()');
    }
  }
  await go('explorer');
  await until('document.body.textContent.includes("Nuit libanaise")');
  assert.equal(loggedIn, false);
  assert.equal(await ev('document.querySelector(".pm-header__login").getAttribute("href")'), '#/connexion');
  assert.equal(await ev('document.querySelector(".pm-explorer__banner").getAttribute("href")'), '#/connexion');
  assert.equal(await ev('document.querySelector(".pm-suggestions__grid .pm-table-card").getAttribute("href")'),'#/connexion');
  assert.equal(await ev('document.querySelector(".pm-table-card__tags").textContent.trim()'),'PhotoJazzVoyages');
  assert.equal(await ev('document.querySelector(".pm-table-card__portrait img").getAttribute("src")'),'/home/Image25.webp');
  assert.equal(await ev('document.querySelector(".pm-table-card__demo").textContent'),'Démo');
  await captureAudit('explorer-public-live');
  publicCatalogueFailure = true;
  await go('');
  await until('!!document.querySelector(".pm-featured [role=alert] button")');
  assert.equal(await ev('document.querySelectorAll(".pm-featured .pm-table-card").length'),0);
  publicCatalogueFailure = false;
  emptyCatalogue = true;
  await ev('document.querySelector(".pm-featured [role=alert] button").click()');
  await until('!!document.querySelector(".pm-suggestions__empty[role=status]")');
  assert.equal(await ev('document.querySelectorAll(".pm-featured .pm-table-card").length'),0);
  emptyCatalogue = false;
  await go('mon-profil/invite');
  await until('document.body.textContent.includes("Connectez-vous pour continuer")');
  assert.deepEqual(await ev('[...document.querySelectorAll(".pm-skip-link")].map(link => link.hash)'), ['#contenu-principal']);
  await go('explorer');
  await until('!!document.querySelector(".pm-explorer__banner")');
  await ev('document.querySelector(".pm-explorer__banner").click()');
  await until('!!document.querySelector(".pm-login__actions a")');
  assert.equal(await ev('window.location.hash'), '#/connexion');
  assert.equal(loggedIn, false);
  await ev('document.querySelector(".pm-login__actions a").click()');
  await until('!!document.querySelector("input[name=firstName]")');
  await go('confidentialite');
  await until('!!document.querySelector(".pm-legal")');
  assert.equal(profile,null,'privacy is accessible before profile completion');
  await go('plan-du-site');
  await until(`!!document.querySelector('main a[href="#/profil"]')`);
  await ev(`document.querySelector('main a[href="#/profil"]').click()`);
  await until('!!document.querySelector("input[name=firstName]")');
  await captureAudit('profile-step-1');
  await ev('document.querySelector(".pm-form-actions a").click()');
  await until('location.hash === "#accueil" && !!document.querySelector(".pm-hero")');
  assert.equal(profile, null);
  await go('mes-repas/invite');
  await until('location.hash === "#/profil" && !!document.querySelector("input[name=firstName]")');
  for (const [name, value] of Object.entries({firstName:'Alex',lastName:'Test',city:'Grenoble'})) {
    await ev(`{ const input = document.querySelector('[name=${name}]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)}); input.dispatchEvent(new Event('input',{bubbles:true})); }`);
  }
  assert.equal(await ev('document.querySelector("[aria-controls=account-navigation]").textContent.trim()'), 'Alex');
  const choose = text => ev(`[...document.querySelectorAll('.pm-preference-choices .pm-profile__choices label')].find(label => label.textContent.trim() === ${JSON.stringify(text)}).querySelector('input').click()`);
  await choose('Français');
  await ev('document.querySelector("form").requestSubmit()');
  await until('document.body.textContent.includes("Préférences culinaires")');
  await captureAudit('profile-step-2');
  await ev('document.querySelector("form").requestSubmit()');
  await until('document.body.textContent.includes("Vos préférences d\'expérience")');
  await captureAudit('profile-step-3');
  await choose('Rencontrer des locaux'); await choose('Randonnée'); await choose('Calme et détendue');
  failure = true;
  await ev('document.querySelector("form").requestSubmit()');
  await until('!!document.querySelector("[role=alert]")');
  assert.equal(profile, null);
  failure = false;
  await ev('document.querySelector("form").requestSubmit()');
  await until('document.body.textContent.includes("Profil créé !")');
  await captureAudit('profile-confirmation');
  assert.equal(await ev('document.querySelector(".pm-confirmation__icon img").getBoundingClientRect().width'),32);
  assert.equal(profile.firstName, 'Alex'); assert.equal(profile.consent, false);
  assert.deepEqual(profile.languages, ['français']); assert.deepEqual(profile.affinities, ['randonnée']);
  await go('plan-du-site');
  await until(`!!document.querySelector('main a[href="#/messages"]')`);
  await ev(`document.querySelector('main a[href="#/mes-repas/invite"]').click()`);
  await until('document.body.textContent.includes("Aucun repas à venir")');
  await captureAudit('meals-empty-guest');
  await go('mes-repas/hote');
  await until('document.body.textContent.includes("Devenez hôte")');
  await captureAudit('meals-empty-host');
  await go('mon-profil/invite');
  await until('document.querySelector("[name=firstName]")?.value === "Alex"');
  assert.equal(await ev('document.querySelector("[name=firstName]").matches(":disabled")'), true);
  assert.equal(await ev('document.querySelector(".pm-profile__identity strong img")'),null);
  await ev('window.__reloadMarker = true'); await cmd('Page.reload');
  await until('!window.__reloadMarker && document.querySelector("[name=firstName]")?.value === "Alex"');
  assert.equal(await ev('document.querySelector("[aria-controls=account-navigation]").textContent.trim()'), 'Alex');
  await ev('document.querySelector("[aria-label=\\\"Modifier Informations personnelles\\\"]").click()');
  await until('document.activeElement?.name === "firstName"');
  assert.equal(await ev('["city","neighborhood"].every(name=>document.querySelector("[name="+name+"]").getClientRects().length>0)'),true);
  await ev(`{ const input = document.querySelector('[name=firstName]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Max'); input.dispatchEvent(new Event('input',{bubbles:true})); }`);
  await ev('document.querySelector("[name=firstName]").form.requestSubmit()');
  await until('document.body.textContent.includes("Modifications enregistrées.")');
  assert.equal(profile.firstName, 'Max');
  await until('document.activeElement?.getAttribute("aria-label")==="Modifier Informations personnelles"');
  assert.equal(await ev('document.querySelectorAll(".pm-profile__stats > div").length'),2);
  assert.equal(await ev('document.querySelector(".pm-profile__completion")'),null);
  assert.equal(await ev('document.querySelector(".pm-profile__identity strong img")?.alt'),'Profil vérifié');
  assert.equal(await ev('document.querySelector(".pm-profile__identity time")?.textContent'),'Membre depuis mars 2026');
  for (const width of [1440, mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.equal(await ev('document.querySelector(".pm-consent input").getBoundingClientRect().height'), 16);
    assert.equal(await ev('document.querySelector(".pm-consent input").getBoundingClientRect().width'), 16);
    assert.equal(await ev('document.querySelector("[aria-controls=account-navigation]").getBoundingClientRect().width < 165'), true);
    assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0);
  }
  await ev('document.querySelector(\'[aria-label="Modifier Mes préférences"]\').click()');
  await until('document.querySelector("#profile-consent-help")?.getClientRects().length > 0');
  assert.equal(await ev('document.querySelector(".pm-consent input").matches(":enabled")'),true);
  assert.equal(await ev('[...document.querySelectorAll(".pm-preference-choices legend")].some(el=>el.textContent.includes("Intolérances") && el.getClientRects().length)'), true);
  await ev('document.querySelector(".pm-consent input").form.requestSubmit()');
  await until('document.activeElement?.getAttribute("aria-label")==="Modifier Mes préférences"');
  assert.equal(profile.consent,false);
  await ev('window.__reloadMarker = true'); await cmd('Page.reload');
  await until('!window.__reloadMarker && document.querySelector("[name=firstName]")?.value === "Max"');
  emptyCatalogue = true;
  for (const route of ['', 'explorer']) {
    await go(route);
    await until('document.querySelector(".pm-suggestions__empty[role=status]")?.textContent.includes("Aucune table")');
    assert.equal(await ev('document.querySelectorAll(".pm-table-card").length'),0,'empty catalogues must not show sample meals');
  }
  for (const route of ['', 'explorer', 'mon-profil/invite']) {
    await go(route);
    await until('!!document.querySelector(".pm-header")');
    for (const width of [1440, mobileWidth]) {
      await cmd('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      if (width === 1440) {
        assert.equal(await ev('Math.abs((document.querySelector("#home-nav").getBoundingClientRect().left + document.querySelector("#home-nav").getBoundingClientRect().right) / 2 - document.documentElement.clientWidth / 2) < 1'), true);
      }
      assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0);
    }
  }
  await go('explorer');
  await until('document.querySelector(".pm-suggestions__empty")?.textContent.includes("Aucune table")');
  assert.equal(await ev('!!document.querySelector(".pm-explorer__search")'), true);
  assert.equal(await ev('getComputedStyle(document.querySelector(\'[aria-label="Catégories suivantes"] img\')).transform'), 'matrix(-1, 0, 0, -1, 0, 0)');
  await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  assert.equal(await ev(`(() => {
    const dish=document.querySelector('.pm-cuisine > span');
    const motion=dish.getAnimations().find(animation=>animation.animationName==='pm-dish-float');
    if(!motion) return false;
    motion.pause();
    motion.currentTime=1000;
    const before=getComputedStyle(dish).transform;
    motion.currentTime=2000;
    return before!==getComputedStyle(dish).transform;
  })()`),true,'dish animation changes the rendered transform');
  await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await ev('document.querySelector(".pm-cuisine > span").getAnimations().length'),0,'reduced motion stops decorative movement');
  assert.equal(await ev('getComputedStyle(document.querySelector(".pm-cuisine")).transitionDuration'),'0s');
  assert.equal(await ev('document.querySelector(".pm-explorer__date-placeholder").textContent.trim()'),"Quand ?");
  for (const width of [1440, mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.equal(await ev('document.querySelectorAll(".pm-cuisine").length'),10,'ten cuisine categories');
    assert.equal(await ev('(() => { const row = document.querySelector(".pm-explorer__cuisines"); return row.scrollWidth > row.clientWidth; })()'), true,'carousel has more categories at ' + width);
    await ev('document.querySelector(".pm-explorer__cuisines").scrollTo({left:0,behavior:"instant"})');
    await until('document.querySelector(\'[aria-label="Catégories précédentes"]\').disabled');
    await ev('document.querySelector(\'[aria-label="Catégories suivantes"]\').click()');
    await until('document.querySelector(".pm-explorer__cuisines").scrollLeft > 100');
    await until('!document.querySelector(\'[aria-label="Catégories précédentes"]\').disabled');
    await wait(600);
    await ev('document.querySelector(\'[aria-label="Catégories précédentes"]\').click()');
    await wait(600);
    await until('document.querySelector(".pm-explorer__cuisines").scrollLeft <= 1');
  }
  await ev('document.querySelector(\'[aria-label="Catégories suivantes"]\').click()');
  await until('document.querySelector(".pm-explorer__cuisines").scrollLeft > 100');
  await until('!!document.querySelector(\'[aria-label="Catégories précédentes"]:enabled\')');
  await ev('document.querySelector(\'[aria-label="Catégories précédentes"]\').click()');
  await until('document.querySelector(".pm-explorer__cuisines").scrollLeft <= 1');
  await ev('document.querySelector(".pm-explorer__cuisines").scrollTo({left:10000,behavior:"instant"})');
  await until('document.querySelector(\'[aria-label="Catégories suivantes"]\').disabled');
  await ev('document.querySelector(".pm-cuisine:last-child").click()');
  for(let i=0;i<100 && explorerCuisine!=='turque';i++) await wait(50);
  assert.equal(explorerCuisine,'turque','new category filters the catalogue');
  await ev('document.querySelector(".pm-cuisine:last-child").click()');
  await ev('document.querySelector(".pm-explorer__cuisines").scrollTo({left:0,behavior:"instant"})');
  await ev(`{
    const input = document.querySelector('[name="date"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '2099-01-02');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.form.requestSubmit();
  }`);
  await until('document.body.textContent.includes("Aucun repas ne correspond")');
  assert.equal(explorerDate, '2099-01-02');
  assert.equal(await ev('!!document.querySelector(".pm-explorer__date-placeholder")'), false);
  await ev('[...document.querySelectorAll(".pm-explorer__categories img")].forEach(i=>i.loading="eager")');
  await until('[...document.querySelectorAll(".pm-explorer__categories img")].every(i=>i.complete && i.naturalWidth>0)');
  await ev('document.querySelector(".pm-cuisine").click()');
  await until('document.body.textContent.includes("Aucun repas ne correspond")');
  await ev('document.querySelector(".pm-explorer__filter-toggle").click()');
  await until('!document.querySelector("#explorer-filters").hidden');
  assert.equal(await ev('document.querySelector(".pm-explorer__filter-toggle").getAttribute("aria-controls")'), 'explorer-filters');
  for (const width of [1440,mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await ev('document.querySelector(".pm-explorer__filter-toggle").click()');
    const resultsBefore=await ev('document.querySelector(".pm-explorer__content").getBoundingClientRect().top+scrollY');
    await ev('document.querySelector(".pm-explorer__filter-toggle").click()');
    await until('!document.querySelector("#explorer-filters").hidden');
    assert.equal(await ev(`(() => {
      const panel=document.querySelector('#explorer-filters').getBoundingClientRect();
      const toggle=document.querySelector('.pm-explorer__filter-toggle').getBoundingClientRect();
      const content=document.querySelector('.pm-explorer__content').getBoundingClientRect();
      return panel.top >= toggle.bottom && panel.top-toggle.bottom <= 24 && content.top < panel.bottom && panel.right <= innerWidth && panel.left >= 0 && getComputedStyle(document.querySelector('#explorer-filters')).position==='absolute';
    })()`),true,'filters overlay the cards below their toggle at ' + width);
    assert.equal(await ev('document.querySelector(".pm-explorer__content").getBoundingClientRect().top+scrollY'),resultsBefore,'opening filters does not push results at ' + width);
    assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0,'open filters fit at ' + width);
    if(process.env.PM_EXPLORER_QA_DIR){
      fs.mkdirSync(process.env.PM_EXPLORER_QA_DIR,{recursive:true});
      await ev('document.fonts.ready');
      await ev('window.scrollTo(0,document.querySelector(".pm-explorer__filter-toggle").getBoundingClientRect().top+scrollY-180)');
      const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      fs.writeFileSync(path.join(process.env.PM_EXPLORER_QA_DIR,'filters-'+width+'.png'),Buffer.from(shot.data,'base64'));
    }
  }
  await ev(`{
    document.querySelector('[name=diet]').value='vegan';
    document.querySelector('[name=language]').value='fr';
    document.querySelector('#explorer-filters [type=submit]').click();
  }`);
  await until('document.body.textContent.includes("Aucun repas ne correspond")');
  for(let i=0;i<100 && explorerExtraFilters?.diet!=='vegan';i++) await wait(50);
  assert.deepEqual(explorerExtraFilters,{diet:'vegan',language:'fr'},'external filter controls are submitted with the search form');
  assert.equal(await ev('document.querySelector("#explorer-filters").hidden'),true,'applying filters closes the popup');
  await ev('document.querySelector(".pm-explorer__filter-toggle").click()');
  await until('document.activeElement?.name === "diet"');
  await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until('document.querySelector("#explorer-filters").hidden');
  assert.equal(await ev('document.activeElement===document.querySelector(".pm-explorer__filter-toggle")'),true,'Escape restores focus to Filters');
  await ev('document.querySelector(".pm-explorer__filter-toggle").click()');
  await until('!document.querySelector("#explorer-filters").hidden');
  await ev('document.querySelector(".pm-explorer__heading").dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))');
  await until('document.querySelector("#explorer-filters").hidden');
  await ev('document.querySelector(".pm-explorer__filter-toggle").click()');
  await ev('document.querySelector(\'[aria-label="Fermer les filtres"]\').click()');
  assert.equal(await ev('document.querySelector("#explorer-filters").hidden'),true,'close button dismisses filters');
  await ev('document.querySelector(".pm-explorer__filter-toggle").click()');
  await ev('document.querySelector("[type=reset]").click()');
  await until('document.querySelector(".pm-suggestions__empty")?.textContent.includes("Aucune table")');
  assert.equal(await ev('document.querySelector("[name=date]").value'), '');
  assert.equal(await ev('document.querySelector("[name=diet]").value'), '');
  assert.equal(await ev('document.querySelector("[name=language]").value'), '');
  emptyCatalogue = false;
  await go('portefeuille/hote');
  await until('document.body.textContent.includes("Préparez votre espace hôte")');
  assert.equal(await ev('document.querySelectorAll(".pm-wallet__balances").length'),0,'non-host wallet has no misleading balances');
  assert.equal(await ev('document.querySelector(\'a[href="#/candidature"]\').textContent.trim()'),'Commencer ma candidature');
  assert.equal(await ev('!!document.querySelector(\'a[href="#/portefeuille/invite"]\')'),true,'guest can return to own wallet');
  await captureAudit('wallet-non-host');
  await go('mon-profil/hote');
  await until('location.hash === "#/mon-profil/hote" && !!document.querySelector(\'a[href="#/candidature"]\') && !document.querySelector(".pm-wallet")');
  await ev('document.querySelector(\'a[href="#/candidature"]\').click()');
  await until('document.body.textContent.includes("Parlez-nous de vous")');
  const checkMissingChoice = async (group, message) => {
    await ev(`{
      const next = document.querySelector('.pm-host-application .pm-form-actions button[type=submit]');
      next.focus();
      next.click();
    }`);
    await until(`document.activeElement === document.querySelector('[data-required-group="${group}"] input')`);
    assert.equal(await ev('document.activeElement.closest("fieldset").getAttribute("aria-describedby")'), 'application-error');
    assert.equal(await ev('document.querySelector("#application-error[role=alert]").textContent'), message);
    assert.equal(await ev(`[document.activeElement, document.querySelector("#application-error")].every(element => {
      const {top, bottom} = element.getBoundingClientRect();
      return top >= document.querySelector(".pm-header").getBoundingClientRect().bottom && bottom <= innerHeight;
    })`), true, group + ' error and focus are visible together');
  };
  const checkChoiceCleared = async () => {
    assert.equal(await ev('document.querySelector("#application-error, .pm-host-application .pm-choices[aria-describedby]")'), null);
  };
  const captureApplication = async stage => {
    assert.equal(await ev('document.querySelectorAll(".pm-host-application h1").length'), 1);
    if (stage >= 3) assert.equal(await ev('document.querySelectorAll(".pm-host-application h2").length'), 1);
    for (const width of [1440,mobileWidth]) {
      await cmd('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
      await ev('window.scrollTo({top:0,behavior:"instant"})');
      await ev('document.fonts.ready');
      await ev('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      await until('[...document.querySelectorAll(".pm-host-application img")].every(img => img.complete && img.naturalWidth>0)');
      assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0,'host application ' + stage + ' at ' + width);
      assert.equal(await ev('[...document.querySelectorAll(".pm-host-application img")].every(img => Math.abs(img.getBoundingClientRect().width-img.naturalWidth)<1 && Math.abs(img.getBoundingClientRect().height-img.naturalHeight)<1)'),true,'host application asset geometry');
      if(process.env.PM_QA_DIR) {
        fs.mkdirSync(process.env.PM_QA_DIR,{recursive:true});
        const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
        fs.writeFileSync(path.join(process.env.PM_QA_DIR,'host-application-' + stage + '-' + width + '.png'),Buffer.from(shot.data,'base64'));
      }
    }
  };
  await captureApplication(1);
  await cmd('Emulation.setDeviceMetricsOverride',{width:mobileWidth,height:667,deviceScaleFactor:1,mobile:false});
  await ev(`{
    const description=document.querySelector('textarea[name=description]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(description,'Une cuisine de famille et de saison, partagée autour d’une grande table pour faire de nouvelles rencontres et découvrir les histoires de chacun.');
    description.dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelectorAll('[data-required-group=languages] input:checked').forEach(input => input.click());
  }`);
  await checkMissingChoice('languages', 'Choisissez au moins une langue.');
  await checkMissingChoice('languages', 'Choisissez au moins une langue.');
  await ev(`{
    const language=document.querySelector('[name=otherLanguage]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(language,'Langue des signes');
    language.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  assert.equal(await ev('document.querySelector("[name=otherLanguage]").value'),'Langue des signes');
  await checkChoiceCleared();
  await ev('document.querySelector("[data-required-group=languages] input").click()');
  await ev('document.querySelector(".pm-host-application form").requestSubmit()');
  await until('document.body.textContent.includes("Informations pratiques")');
  assert.equal(hostApplication.step,2);
  assert.equal(await ev("window.location.href"), origin + "/#/candidature");
  await ev('window.__reloadMarker = true'); await cmd('Page.reload');
  await until('!window.__reloadMarker && !!document.querySelector("[name=capacity]")');
  await ev(`{ for(const [name,value] of Object.entries({capacity:'6',price:'25.50'})) { const input=document.querySelector('[name='+name+']');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true})); } }`);
  assert.equal(await ev('document.querySelector("[name=price]").value'),'25.50');
  await checkMissingChoice('days', 'Choisissez au moins un jour disponible.');
  await ev('document.querySelector(".pm-host-application .pm-form-actions button[type=button]").click()');
  await until('document.querySelector("[name=otherLanguage]")');
  await checkChoiceCleared();
  await ev('document.querySelector(".pm-host-application form").requestSubmit()');
  await until('document.querySelector("[name=capacity]")');
  await checkMissingChoice('days', 'Choisissez au moins un jour disponible.');
  await ev('[...document.querySelectorAll(".pm-choices label")].find(label => label.textContent.trim()==="Samedi").querySelector("input").click()');
  await checkChoiceCleared();
  await captureApplication(2);
  await ev('document.querySelector(".pm-host-application form").requestSubmit()');
  await until('document.body.textContent.includes("Vérification et paiement")');
  assert.equal(hostApplication.details.priceCents,2550);
  assert.ok(hostApplication.details.languages.includes('langue des signes'));
  assert.equal(await ev('document.querySelector(".pm-host-application form").checkValidity()'),false);
  await captureApplication(3);
  assert.equal(await ev('document.querySelectorAll(".pm-host-application form button[type=submit]").length'), 1);
  assert.equal(await ev('document.querySelector(".pm-host-application form button[type=submit]").textContent.trim()'), 'Confirmer');
  assert.equal(await ev('document.querySelectorAll(".pm-host-application__stripe :is(button,a)").length'), 0);
  await ev('document.querySelector(".pm-host-application form button[type=submit]").click()');
  assert.equal(isHost,false);
  assert.equal(stripeOnboardingRequests,0);
  await ev('document.querySelector("[name=acceptTerms]").click(); document.querySelector("[name=acceptCharter]").click()');
  await ev('document.querySelector(".pm-host-application form").requestSubmit()');
  await until('document.body.textContent.includes("Candidature enregistrée !") && document.body.textContent.includes("Stripe autorise")');
  assert.equal(isHost,true);
  assert.equal(await ev('document.body.textContent.includes("Compte Stripe prêt")'),true);
  assert.equal(await ev('document.body.textContent.includes("Complétez les informations demandées par Stripe.")'),false);
  assert.equal(await ev('document.querySelector(\'.pm-confirmation a[href="#/creer-repas"]\').classList.contains("pm-button--red")'),true);
  await captureApplication(4);
  assert.equal(stripeOnboardingRequests,0,'only the dedicated action starts Stripe onboarding');
  hostPayoutsEnabled = false;
  await cmd('Page.reload'); await until('document.body.textContent.includes("La vérification Stripe reste à compléter")');
  assert.equal(await ev('document.body.textContent.includes("Compte Stripe prêt")'),false);
  assert.equal(await ev('document.body.textContent.includes("Complétez les informations demandées par Stripe.")'),true);
  hostPayoutsEnabled = true;
  await cmd('Page.reload'); await until('document.body.textContent.includes("Modifier mon compte Stripe")');
  await ev('[...document.querySelectorAll(".pm-confirmation button")].find(button => button.textContent.includes("Modifier mon compte Stripe")).click()');
  await until('document.body.textContent.includes("Lien Stripe indisponible")');
  assert.equal(stripeOnboardingRequests,1);
  await go('mon-profil/hote');
  await until('!!document.querySelector(".pm-profile__table-summary .pm-profile__edit")');
  assert.equal(await ev('document.querySelector("[name=tableLanguages]").getClientRects().length'),0);
  await ev('document.querySelector(".pm-profile__table-summary .pm-profile__edit").focus()');
  await pressKey('Enter', 13);
  await until('document.activeElement?.name==="specialties"');
  await ev('document.querySelector("[name=specialties]").value="Libanaise, mezze";document.querySelector("[name=supportedDiets]").value="Végétarien, sans lactose"');
  await ev('document.querySelector("[name=tableLanguages]").value="français"');
  await pressKey('Enter', 13);
  await until('document.querySelector(".pm-profile__table-summary [role=status]")?.textContent === "Enregistré."');
  await until('document.activeElement === document.querySelector(".pm-profile__table-summary .pm-profile__edit")');
  assert.equal(await ev('document.querySelector(".pm-profile__table-summary").textContent.includes("mezze")'),true);
  assert.deepEqual(table.languages, ['français']);
  assert.equal(await ev('document.querySelector(".pm-profile__completion progress")?.value'),100);
  await pressKey('Enter', 13);
  await until('document.activeElement?.name==="specialties"');
  await ev('document.querySelector("[name=specialties]").value="Autre"');
  await pressKey('Tab', 9, 8);
  assert.equal(await ev('document.activeElement.matches(".pm-profile__table button.pm-history__link")'), true);
  await pressKey('Enter', 13);
  await until('document.activeElement === document.querySelector(".pm-profile__table-summary .pm-profile__edit")');
  assert.equal(await ev('document.querySelector(".pm-profile__table-summary").textContent.includes("mezze")'),true);
  await go('creer-repas');
  await until('!!document.querySelector(".pm-create [name=title]")');
  assert.equal(await ev('document.querySelector("[name=capacity]").value'),'6');
  assert.equal(await ev('document.querySelector("[name=contribution]").value'),'25.5');
  assert.equal(await ev('document.querySelectorAll(".pm-create__course-slot:not(.pm-create__cover-upload)").length'),4);
  await captureAudit('creation-empty');
  await ev('document.querySelector(".pm-create__step-nav .pm-button--yellow").click()');
  assert.equal(await ev('document.querySelector(".pm-create__layout").dataset.step'), '1', 'empty required fields prevent advancing on mobile');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await until('!!document.querySelector("button[aria-label*=dessert]:not([aria-haspopup])")');
  await ev('document.querySelector(\'[aria-label="Ajouter dessert"]\').click()');
  await until('document.querySelector(".pm-create__dish select")?.value === "dessert"');
  await until('document.activeElement === document.querySelector(".pm-create__dish input")');
  await ev('[...document.querySelectorAll("button")].find(button=>button.textContent.includes("Retirer ce plat")).click()');
  assert.equal(await ev('document.querySelectorAll(".pm-create__course-slot:not(.pm-create__cover-upload)").length'),4);
  await ev(`(async () => {
    const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    const input=document.querySelector('[aria-label="Photo plat"]');
    const transfer=new DataTransfer();transfer.items.add(new File([blob],'dish.png',{type:'image/png'}));
    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await until('!!document.querySelector(".pm-create__dish .pm-photo-input > img")');
  assert.equal(await ev('document.querySelector(".pm-create__dish select").value'),'main');
  await ev('[...document.querySelectorAll("button")].find(button=>button.textContent.includes("Retirer ce plat")).click()');
  assert.equal(await ev('document.querySelectorAll(".pm-create__course-slot:not(.pm-create__cover-upload)").length'),4);
  await ev(`{
    for (const [name,value] of Object.entries({title:'Repas publié',kind:'française',ambience:'calme',languages:'fr',date:'2099-01-01',time:'19:00',street:'12 rue de test',postalCode:'38000',city:'Grenoble'})) {
      const input = document.querySelector('[name='+name+']');
      const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,'value').set.call(input,value);
      input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input',{bubbles:true}));
    }
    const description = document.querySelector('textarea[name=description]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(description,'Un repas convivial fait maison.');
    description.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await ev('[...document.querySelectorAll("button")].find(button=>button.textContent.includes("Ajouter un plat")).click()');
  await ev(`{
    const input = document.querySelector('.pm-create__dish input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Gratin maison');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await ev(`(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 16; canvas.height = 16;
    const context = canvas.getContext('2d'); context.fillStyle = '#236d77'; context.fillRect(0,0,16,16);
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    for (const input of document.querySelectorAll('[aria-label="Photo de couverture"],.pm-create__dish input[type=file]')) {
      const transfer = new DataTransfer(); transfer.items.add(new File([blob],'meal.png',{type:'image/png'}));
      input.files = transfer.files; input.dispatchEvent(new Event('change',{bubbles:true}));
    }
  })()`);
  await until('document.querySelectorAll(".pm-photo-input > img").length === 2');
  for (const [price, cents] of [['', undefined], ['0', 0], ['25.5', 2550]]) {
    await ev(`{
      const input = document.querySelector('[name=contribution]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(price)});
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }`);
    await ev('[...document.querySelectorAll("button")].find(button=>button.textContent.includes("Enregistrer le brouillon")).click()');
    await until('document.body.textContent.includes("Brouillon enregistré")');
    assert.equal(mealDraft.payload.contributionCents, cents, 'draft must distinguish a cleared price from a free meal');
    await go('mes-repas/hote');
    await until('!!document.querySelector(\'a[href^="#/creer-repas/"]\')');
    await ev('document.querySelector(\'a[href^="#/creer-repas/"]\').click()');
    await until('document.querySelector("[name=title]")?.value === "Repas publié"');
    assert.equal(await ev('document.querySelector("[name=contribution]").value'), price);
    assert.equal(await ev('document.querySelector("[name=contribution]").checkValidity()'), cents !== undefined);
    if (cents === undefined) {
      await ev('document.querySelector(".pm-create__policy input").click()');
      await ev('document.querySelector(".pm-create__layout").requestSubmit()');
      await until('document.activeElement?.name === "contribution"');
      assert.equal(publicationCount, 0, 'a draft without a price cannot be published');
    }
  }
  assert.equal(await ev('document.querySelector(".pm-create__dish input").value'), 'Gratin maison');
  assert.equal(await ev('document.querySelectorAll(".pm-photo-input > img").length'), 2);
  for (const width of [1440,mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
    assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, 'meal creation at ' + width + ' ' + await ev('JSON.stringify([...document.querySelectorAll(".pm-create *")].filter(el=>el.getBoundingClientRect().right>document.documentElement.clientWidth).map(el=>[el.tagName,el.className,el.getBoundingClientRect().right]).slice(0,8))'));
    if (process.env.PM_QA_DIR) {
      fs.mkdirSync(process.env.PM_QA_DIR,{ recursive: true });
      const shot = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      fs.writeFileSync(path.join(process.env.PM_QA_DIR,'creation-' + width + '.png'), Buffer.from(shot.data,'base64'));
    }
  }
  await cmd('Emulation.setDeviceMetricsOverride', { width: 393, height: 1000, deviceScaleFactor: 1, mobile: false });
  await ev('document.querySelector(".pm-create__preview-interests button").click()');
  await until('document.querySelector(".pm-create dialog")?.open');
  assert.equal(await ev('document.querySelector("#preview-title").textContent'),'Repas publié');
  await pressKey('Escape',27);
  await until('!document.querySelector(".pm-create dialog").open');
  assert.match(await ev('document.querySelector(".pm-create__fees div:last-child dd").textContent'),/^130,05/);
  for (const step of [1, 2, 3, 4, 5]) {
    assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, 'mobile meal creation at step ' + step);
    assert.equal(await ev('document.querySelectorAll(".pm-create__section").length'), 5);
    assert.equal(await ev('[...document.querySelectorAll(".pm-create__section")].filter(section => section.getClientRects().length).length'), 1);
    assert.equal(await ev(`(() => {
      const card = document.querySelector(".pm-create__preview-card").getBoundingClientRect();
      const section = document.querySelector(".pm-create__section:nth-child(${step})").getBoundingClientRect();
      const publish = document.querySelector(".pm-create__preview [type=submit]");
      return card.height > 0 && card.bottom <= section.top &&
        Boolean(publish.getClientRects().length) === ${step === 5};
    })()`), true, 'preview position and publish visibility at step ' + step);
    if (process.env.PM_QA_DIR) {
      await ev('new Promise(resolve => requestAnimationFrame(() => {window.scrollTo(0,0); requestAnimationFrame(resolve)}))');
      await until('window.scrollY === 0');
      const {cssContentSize} = await cmd('Page.getLayoutMetrics');
      const shot = await cmd('Page.captureScreenshot', {format:'png', captureBeyondViewport:true, clip:{...cssContentSize, scale:1}});
      fs.writeFileSync(path.join(process.env.PM_QA_DIR, 'creation-mobile-393-step-' + step + '.png'), Buffer.from(shot.data, 'base64'));
    }
    if (step === 3) {
      await ev('document.querySelector("button[aria-label*=dessert]").click()');
      await until('document.querySelector(".pm-dish")?.open && document.activeElement.name === "dishName"');
      assert.equal(await ev('document.querySelector(".pm-dish form").checkValidity()'),false);
      assert.equal(await ev('document.querySelector(".pm-dish").scrollWidth <= document.querySelector(".pm-dish").clientWidth'),true);
      if (process.env.PM_QA_DIR) {
        const clip = await ev('(() => {const {x,y,width,height}=document.querySelector(".pm-dish").getBoundingClientRect();return {x:x+window.scrollX,y:y+window.scrollY,width,height,scale:1}})()');
        const shot = await cmd('Page.captureScreenshot',{format:'png',clip});
        fs.writeFileSync(path.join(process.env.PM_QA_DIR,'creation-dish-393.png'),Buffer.from(shot.data,'base64'));
      }
      await pressKey('Escape',27);
      await until('!document.querySelector(".pm-dish")');
      assert.equal(await ev('document.querySelectorAll(".pm-create__dish").length'),1);
      await ev('document.querySelector("button[aria-label*=dessert]").click()');
      await until('document.querySelector(".pm-dish")?.open');
      await ev('document.querySelector("[name=dishName]").focus()');
      await cmd("Input.insertText", {text:"Clafoutis"});
      await ev('document.querySelector(".pm-dish form").requestSubmit()');
      await until('!document.querySelector(".pm-dish") && document.querySelectorAll(".pm-create__dish").length===2');
      await ev('document.querySelector(".pm-create__dish [aria-label*=Clafoutis]").click()');
      await until('document.querySelectorAll(".pm-create__dish").length===1');
      await ev('document.querySelector(".pm-create__dish .pm-button").click()');
      await until('document.querySelector(".pm-dish [name=dishName]")?.value === "Gratin maison"');
      for (const tag of ['Végétarien','Lait']) {
        await ev('[...document.querySelectorAll(".pm-dish [aria-pressed]")].find(b=>b.textContent === "' + tag + '").click()');
      }
      await ev('document.querySelector(".pm-dish form").requestSubmit()');
      await until('!document.querySelector(".pm-dish")');
      await until('document.querySelector(".pm-create__dish-tags")?.textContent.includes("végétarien") && document.querySelector(".pm-create__dish-tags")?.textContent.includes("lait")');
      await ev('document.querySelector(".pm-create__dish .pm-button").click()');
      await until('document.querySelector(".pm-dish")?.open');
      assert.equal(await ev('document.querySelectorAll(".pm-dish [aria-pressed=true]").length'),2);
      await ev('document.querySelector(".pm-dish [aria-pressed=true]").click()');
      await pressKey('Escape',27);
      await until('!document.querySelector(".pm-dish")');
      assert.equal(await ev('document.querySelectorAll(".pm-create__dish .pm-photo-input > img").length'),1);
    }
    if (step === 5) {
      await ev('document.querySelector(".pm-create__languages summary").click()');
      const toggleLanguage = () => ev('[...document.querySelectorAll(".pm-create__languages [aria-pressed]")].find(b=>b.textContent === "Anglais").click()');
      await toggleLanguage();
      assert.equal(await ev('document.querySelector("[name=languages]").value.includes("anglais")'), true);
      await toggleLanguage();
      assert.equal(await ev('document.querySelector("[name=languages]").value.includes("anglais")'), false);
      await ev('document.querySelector(".pm-create__languages summary").click()');
    }
    if (step < 5) {
      await ev('document.querySelector(".pm-create__step-nav .pm-button--yellow").click()');
      await until(`document.querySelector(".pm-create__layout")?.dataset.step === "${step + 1}"`);
    }
  }
  await ev('document.querySelector(".pm-create__policy input").click()');
  await ev('document.querySelector(".pm-create__step-nav .pm-button--outline").click()');
  await until('document.querySelector(".pm-create__layout")?.dataset.step === "4"');
  await ev('document.querySelector(".pm-create__layout").requestSubmit()');
  await until('document.querySelector(".pm-create__layout")?.dataset.step === "5"');
  assert.equal(await ev('document.querySelector("[name=title]").value'), 'Repas publié');
  assert.equal(publicationCount, 0, 'submitting step 4 with consent only advances to step 5');
  await ev('document.querySelector(".pm-create__step-nav .pm-button--outline").click()');
  await until('document.querySelector(".pm-create__layout")?.dataset.step === "4"');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await until('!!document.querySelector(".pm-create__dish select")');
  await ev('document.querySelector(".pm-create__layout").requestSubmit()');
  await until('document.body.textContent.includes("Réessayer la publication")');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 393, height: 1000, deviceScaleFactor: 1, mobile: false });
  assert.ok(await ev('document.querySelector(".pm-create__preview [type=submit]:enabled")?.getClientRects().length'), 'retry remains accessible on mobile after a lost desktop publication response');
  await ev('document.querySelector(".pm-create__preview [type=submit]").click()');
  await until('document.body.textContent.includes("Votre repas est publié")');
  assert.equal(published.title, 'Repas publié');
  assert.deepEqual(card.menu[0].diets, ['végétarien']);
  assert.deepEqual(card.menu[0].allergens, ['lait']);
  assert.equal(publicationCount, 1);
  hostRequestsScenario = true;
  await go('mes-repas/hote');
  await until('!!document.querySelector(".pm-history__guests summary")');
  await captureAudit('meals-host-populated');
  assert.equal(await ev('document.body.textContent.includes("Gérer les demandes")'),false);
  assert.equal(await ev('document.querySelectorAll(".pm-meals__section").length'),2);
  await ev('document.querySelector(".pm-history__guests summary").click()');
  await until('document.body.textContent.includes("Sacha · 2 places")');
  await ev(`{const select=document.querySelector('[data-booking-id="${pendingHostRequest}"] select');select.value='accepted';select.form.requestSubmit();}`);
  await until('document.querySelector(".pm-history__status")?.textContent.includes("4/6")');
  assert.equal(hostRequests[0].status,'accepted');
  await ev('document.querySelector(".pm-history__guests summary").click()');
  await until('document.body.textContent.includes("Alex · 2 places")');
  const pastRequest = `[data-booking-id="${hostRequests[2].id}"]`;
  await until(`document.querySelector('${pastRequest}')?.textContent.includes("En attente du paiement")`);
  assert.equal(await ev(`!!document.querySelector('${pastRequest} option[value=cancelled]')`),true);
  assert.equal(await ev(`!!document.querySelector('${pastRequest} option[value=completed]')`),false);
  hostRequests[2].paymentIntentStatus = 'paid';
  await cmd('Page.reload');
  await until(`!!document.querySelector('${pastRequest} option[value=completed]')`);
  await ev(`{document.querySelector('.pm-history__manage').open=true;const select=document.querySelector('[data-booking-id="${hostRequests[2].id}"] select');select.value='completed';select.form.requestSubmit();}`);
  await until('document.body.textContent.includes("Repas hôte passé") && !document.querySelector(".pm-history__manage")');
  assert.equal(hostRequests[2].status,'completed');
  hostRequestsScenario = false;
  await go('messages/' + hostId);
  await until('document.body.textContent.includes("Bonjour, bienvenue à ma table.")');
  await until('!!document.querySelector(".pm-messages__meal")');
  assert.equal(await ev('document.querySelector(".pm-messages__meal").textContent.includes("Réservation acceptée")'),true);
  assert.equal(await ev('document.querySelector(".pm-messages__meal").getAttribute("href")'),'#/mes-repas/invite');
  await ev('[...document.querySelectorAll(".pm-messages__tabs button")].find(button=>button.textContent==="Envoyés").click()');
  await until('document.body.textContent.includes("Aucun message envoyé")');
  await ev('[...document.querySelectorAll(".pm-messages__tabs button")].find(button=>button.textContent==="Reçus").click()');
  assert.equal(await ev('document.querySelector(".pm-messages__sidebar nav a").textContent.includes("Camille")'),true);
  await ev(`{
    const input = document.querySelector('[name=body]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, 'Merci, à bientôt !');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }`);
  await ev('document.querySelector(".pm-messages__composer").requestSubmit()');
  await until('!!document.querySelector(".pm-messages__message.is-mine")');
  assert.equal(messages.at(-1).body, 'Merci, à bientôt !');
  assert.ok(messages[0].readAt,'opening the conversation acknowledges incoming messages');
  assert.equal(await ev('document.querySelector(".pm-messages__message.is-mine time").textContent.includes("Lu")'),false);
  messages.at(-1).readAt=new Date().toISOString();
  messages.push({id:'3',senderId:hostId,body:'Réponse de la table',createdAt:new Date().toISOString(),readAt:null});
  await ev('document.querySelector(".pm-messages__thread header button").click()');
  await until('document.querySelector(".pm-messages__preview")?.textContent === "Réponse de la table"');
  await until('document.querySelector(".pm-messages__message.is-mine time")?.textContent.includes("Lu")');
  await until('document.querySelector(".pm-messages__tabs button[aria-pressed=true]").textContent === "Envoyés"');
  await captureAudit('messages-context');
  await go('portefeuille/invite');
  await until('document.body.textContent.includes("Rechargement")');
  assert.equal(await ev('document.querySelector(".pm-wallet__balance strong").textContent.includes("25,75")'), true);
  await until('!!document.querySelector("[name=topupAmount]")');
  await ev(`{
    const input=document.querySelector('[name=topupAmount]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'25.50');input.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await ev('document.querySelector(".pm-wallet__topup").requestSubmit()');
  await until('document.querySelector(".pm-wallet__topup [role=alert]")?.textContent.includes("Lien Stripe indisponible")');
  assert.equal(checkoutRequests[0].amountCents,2550);
  await cmd('Page.navigate',{url:origin + '/?wallet_topup=success&checkout_request=' + checkoutRequests[0].requestId + '#/portefeuille/invite'});
  await until('document.body.textContent.includes("Retour de Stripe") && !!document.querySelector("[name=topupAmount]")');
  assert.equal(await ev('document.querySelector(".pm-wallet__balance strong").textContent.includes("25,75")'),true,'a browser return does not credit the wallet');
  assert.equal(await ev('document.querySelector("[name=topupAmount]").value'),'25.5','checkout retry survives reload');
  await ev('document.querySelector(".pm-wallet__topup").requestSubmit()');
  await until('document.body.textContent.includes("Rechargement confirmé") && document.querySelector(".pm-wallet__balance strong")?.textContent.includes("51,25")');
  assert.deepEqual(checkoutRequests[0],checkoutRequests[1],'retry uses the same checkout request');
  assert.equal(await ev('sessionStorage.getItem("platemate.topup.fixture-user")'),null);
  for (const width of [1440,mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
    assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0,'guest wallet at ' + width);
    if(process.env.PM_QA_DIR) {
      const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
      fs.writeFileSync(path.join(process.env.PM_QA_DIR,'guest-wallet-' + width + '.png'),Buffer.from(shot.data,'base64'));
    }
  }
  await go('portefeuille/hote');
  await until('document.body.textContent.includes("En attente") && document.body.textContent.includes("Compte de versement")');
  await until('document.body.textContent.includes("4821")');
  await ev('document.querySelector(".pm-wallet__history-heading .pm-history__link").click()');
  await until('document.body.textContent.includes("Table de test 1 actualisée") && document.querySelectorAll(".pm-wallet__table-scroll tbody tr").length === 6');
  assert.equal(await ev('document.querySelectorAll(".pm-wallet__table-scroll tbody tr").length'),6);
  assert.equal(await ev('document.querySelector(".pm-wallet__table-scroll tbody tr").textContent.includes("65,75")'),true,'tip is included in the meal earnings');
  await ev('document.querySelector(".pm-wallet__more").click()');
  await until('document.querySelectorAll(".pm-wallet__table-scroll tbody tr").length === 8');
  await ev('document.querySelector(".pm-wallet__filter-button").click()');
  await ev(`{
    const select=document.querySelector('#wallet-filters select'); select.value='failed'; select.dispatchEvent(new Event('change',{bubbles:true}));
  }`);
  await until('document.body.textContent.includes("Aucun repas ne correspond")');
  await ev('document.querySelector("#wallet-filters button").click()');
  await until('!!document.querySelector(".pm-wallet__table-scroll tbody tr")');
  await ev(`{
    const input=document.querySelector('#wallet-filters input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2099-01-01'); input.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await until('document.body.textContent.includes("Aucun repas ne correspond")');
  await ev('document.querySelector("#wallet-filters button").click()');
  walletStates[1] = 'failed';
  payoutAvailableCents = 85;
  await ev('document.querySelector(".pm-wallet__history-heading .pm-history__link").click()');
  await until('document.body.textContent.includes("Le minimum de versement est de 1 €")');
  await until('document.body.textContent.includes("Échec du versement")');
  assert.equal(await ev('document.querySelector(".pm-wallet__balance--0 strong").textContent.includes("256,15")'),true,'failed payout remains pending until available');
  assert.equal(await ev('document.querySelector(".pm-wallet__balance--1 button").disabled'),true);
  assert.equal(payoutRequested,false);
  payoutAvailableCents = 6375;
  await ev('document.querySelector(".pm-wallet__history-heading .pm-history__link").click()');
  await until('!!document.querySelector(".pm-wallet__balance--1 button:enabled")');
  await ev('document.querySelector(".pm-wallet__balance--1 button").click()');
  await until('document.body.textContent.includes("Le versement de")');
  assert.equal(payoutRequested,true);
  walletStates[1] = 'transferred';
  await ev('document.querySelector(".pm-wallet__filter-button").click()');
  await cmd('Emulation.setDeviceMetricsOverride',{width:393,height:852,deviceScaleFactor:1,mobile:false});
  reviewNeedsPayment = true;
  await go('apres-repas/invite/' + bookingId);
  await until('document.body.textContent.includes("Paiement en attente")');
  assert.equal(await ev('!!document.querySelector(".pm-after__form")'), false);
  assert.equal(await ev(`!!document.querySelector('.pm-after__thanks a[href="#/mes-repas/invite"]')`),true);
  reviewNeedsPayment = false;
  await cmd('Page.reload');
  const reviewStep = async step => {
    await until('document.querySelector(".pm-after__form")?.dataset.step === "' + step + '"');
    assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, 'review step ' + step);
    assert.equal(await ev('!!document.querySelector(".pm-after__submit")'), step === 4);
    if(process.env.PM_QA_DIR) {
      await ev('document.fonts.ready.then(() => true)');
      const shot = await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
      fs.writeFileSync(path.join(process.env.PM_QA_DIR, 'aftermeal-mobile-393-step-' + step + '.png'), Buffer.from(shot.data,'base64'));
    }
  };
  const advanceReview = () => ev('document.querySelector(".pm-after__next").click()');
  await reviewStep(1);
  await until('!!document.querySelector("[name=attendance]")');
  await ev('document.querySelector(\'[name=attendance][value=problem]\').click()');
  await ev(`{
    const input=document.querySelector('.pm-after__report textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'Un problème à signaler concernant le repas.');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await ev('document.querySelector(".pm-after__report").requestSubmit()');
  await until('document.body.textContent.includes("Signalement enregistré")');
  assert.equal(reportCount,1);
  await ev('document.querySelector(\'[name=attendance][value=confirmed]\').click()');
  await advanceReview();
  await reviewStep(2);
  await advanceReview();
  assert.equal(await ev('document.querySelector(".pm-after__form").dataset.step'), '2', 'rating is required');
  await ev('document.querySelector(\'[name=rating][value="4"]\').click()');
  await advanceReview();
  await reviewStep(3);
  await ev(`{
    const input=document.querySelector('textarea[name=comment]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'Une très belle soirée, merci !');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await ev('document.querySelector(".pm-after__back").click()');
  await until('document.querySelector("[name=rating]:checked")?.value === "4"');
  await advanceReview();
  await until('document.querySelector("textarea[name=comment]")?.value === "Une très belle soirée, merci !"');
  await advanceReview();
  await reviewStep(4);
  assert.equal(submittedFeedback,null);
  await ev('document.querySelectorAll("[name=tip]")[1].click()');
  for (const width of [1440,mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
    assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0,'after meal guest at ' + width);
    if(process.env.PM_QA_DIR) {
      const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
      fs.writeFileSync(path.join(process.env.PM_QA_DIR,'aftermeal-guest-' + width + '.png'),Buffer.from(shot.data,'base64'));
    }
  }
  await until('document.querySelector(".pm-after__form")?.dataset.step === "4" && !!document.querySelector(".pm-after__submit")');
  await ev('document.querySelector(".pm-after__submit").click()');
  await until('document.body.textContent.includes("Merci pour votre avis")');
  assert.equal(submittedFeedback.rating,4);
  assert.equal(submittedFeedback.tipCents,200);
  await ev('document.querySelector(".pm-after__followup button").click()');
  await until('!!document.querySelector(".pm-after__report textarea")');
  assert.equal(await ev('document.querySelector(".pm-after__followup a").hash'), '#/messages/' + hostId);
  assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0);
  await cmd('Page.reload');
  await until('!!document.querySelector(".pm-after__followup button")');
  assert.equal(await ev('!!document.querySelector(".pm-after__form")'), false);
  await go('apres-repas/hote/' + slotId);
  await until('document.body.textContent.includes("Votre repas, c’est fait")');
  for (const width of [1440,mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
    assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0,'after meal host at ' + width);
    if(process.env.PM_QA_DIR) {
      const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
      fs.writeFileSync(path.join(process.env.PM_QA_DIR,'aftermeal-host-' + width + '.png'),Buffer.from(shot.data,'base64'));
    }
  }
  for (const route of ['mon-profil/hote','mon-profil/invite','messages/' + hostId, 'portefeuille/hote', 'mes-repas/hote', 'mes-repas/invite']) {
    await go(route);
    await until('!document.querySelector("[role=status]") || !document.querySelector("[role=status]").textContent.includes("Chargement")');
    if(route.startsWith('mon-profil/')) {
      await until('!!document.querySelector(".pm-profile__stats")');
      assert.equal(await ev('document.querySelector(".pm-profile__stats").textContent.includes("Note moyenne")'),route.endsWith('/hote'));
      assert.equal(await ev('document.querySelector(".pm-profile__stats").textContent.includes("Cuisines découvertes")'),route.endsWith('/invite'));
    }
    for (const width of [1440, mobileWidth]) {
      await cmd('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, route + ' at ' + width);
      if (route === 'mon-profil/hote') {
        await until('!!document.querySelector(".pm-profile__table-summary")');
        await until('!!document.querySelector("a[href$=candidature]")');
        assert.equal(await ev('document.querySelector("[name=tableLanguages]").getClientRects().length'),0);
        assert.equal(await ev('document.querySelectorAll(".pm-profile__stats > div").length'),3);
      }
      if (route === 'portefeuille/hote') {
        await until('!!document.querySelector(".pm-wallet__history-table tbody tr")');
        const walletLayout = await ev(`(() => {
          const box = n => document.querySelector(".pm-wallet__balance--" + n).getBoundingClientRect();
          return {
            availableBeforeOtherBalances: box(1).bottom <= box(0).top && box(0).top === box(2).top,
            historyDisplay: getComputedStyle(document.querySelector(".pm-wallet__history-table tbody tr")).display,
          };
        })()`);
        assert.equal(walletLayout.availableBeforeOtherBalances, width === mobileWidth);
        assert.equal(walletLayout.historyDisplay, width === mobileWidth ? 'grid' : 'table-row');
        await until('[...document.querySelectorAll(\'img[src^="/wallet/"]\')].every(i => i.complete && i.naturalWidth > 0)');
        assert.equal(await ev('[...document.querySelectorAll(\'img[src^="/wallet/"]\')].every(i => Math.abs(i.getBoundingClientRect().width-i.naturalWidth) < 1 && Math.abs(i.getBoundingClientRect().height-i.naturalHeight) < 1)'),true,'wallet assets retain their intrinsic geometry');
      }
      if (process.env.PM_QA_DIR) {
        fs.mkdirSync(process.env.PM_QA_DIR, { recursive: true });
        await ev('document.fonts.ready');
        await ev('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        const shot = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        fs.writeFileSync(path.join(process.env.PM_QA_DIR, route.replaceAll('/', '-') + '-' + width + '.png'), Buffer.from(shot.data, 'base64'));
      }
    }
  }
  await go('explorer'); await until('document.body.textContent.includes("Repas de test")');
  paginatedCatalogue = true;
  await ev('location.reload()');
  await until('!!document.querySelector(".pm-explorer__pagination .pm-button--red")');
  await captureAudit('explorer-connected-live');
  await ev('document.querySelector(".pm-explorer__pagination .pm-button--red").click()');
  await until('document.body.textContent.includes("Repas page suivante")');
  assert.equal(await ev('!!document.querySelector(".pm-explorer__pagination .pm-button--red")'), false);
  await ev('document.querySelector(".pm-explorer__pagination button").click()');
  await until('document.body.textContent.includes("Nuit libanaise")');
  await ev('document.querySelector(".pm-table-card").click()');
  await until(`!!document.querySelector('.pm-ticket[aria-label="Table de démonstration"]')`);
  assert.equal(await ev('document.querySelectorAll(".pm-experience__menu article").length'),3);
  assert.equal(await ev('document.querySelectorAll(\'.pm-experience form, .pm-experience a[href^="#/messages"]\').length'),0);
  await captureAudit('demo-table');
  assert.equal(await ev('document.querySelector(".pm-experience__portrait").getBoundingClientRect().height === document.querySelector(".pm-experience__portrait").getBoundingClientRect().width'),true);
  paginatedCatalogue = false;
  const publishedCover = card.coverImage;
  card.coverImage = null;
  await ev('document.querySelector(".pm-ticket a").click()');
  await until('!!document.querySelector(".pm-table-card__cloth")');
  card.coverImage = publishedCover;
  // Exercise the long menu and photo layout while keeping the published dish.
  if (figma) {
    card.coverImage = catalogue[0].coverImage;
    card.menu = [
      {course:'starter', title:'Mezzés à partager', description:'Houmous, crudités et pain pita.', allergens:['sésame', 'gluten'], photo:catalogue[0].coverImage},
      ...card.menu,
      {course:'dessert', title:'Tiramisu', description:'Crème au mascarpone et biscuits au café.', allergens:['lait', 'gluten', 'œufs'], photo:'/home/TiramisuNouvelleIdee1.webp'},
      {course:'drink', title:'Citronnade', description:'Citron pressé et menthe fraîche.', allergens:[], photo:null},
    ];
  }
  await ev(`document.querySelector('a[href^="#/experience/"]').click()`);
  await until('!!document.querySelector("[name=partySize]")');
  assert.equal(await ev('!!document.querySelector(".pm-ticket")'), true);
  await until('document.querySelectorAll(".pm-experience__reviews article").length===4');
  assert.equal(reviewQuery.role,'host');
  assert.equal(await ev('document.querySelectorAll(".pm-experience__averages div").length'),3);
  assert.equal(await ev('document.querySelectorAll(".pm-ticket [name=slot]").length'),2);
  assert.equal(await ev('document.querySelector(".pm-experience__facts").textContent.includes("lait")'),true);
  assert.equal(await ev('document.querySelector(".pm-experience__diets").textContent.includes("Végétarien")'),true);
  if (figma) {
    assert.equal(await ev('document.querySelectorAll(".pm-experience__menu article").length'), 4);
    await ev('[...document.querySelectorAll(".pm-experience img")].forEach(img => img.loading="eager")');
    await until('[...document.querySelectorAll(".pm-experience img")].every(img => img.complete && img.naturalWidth)');
  }
  for (const width of [1440, mobileWidth]) {
    await cmd('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
    assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, 'experience at ' + width);
    if (figma) {
      const menuTop = await ev('document.querySelector(".pm-experience__menu-heading h2").getBoundingClientRect().top + scrollY');
      assert.ok(Math.abs(menuTop - (width === mobileWidth ? 584 : 639)) <= 4, 'menu heading position at ' + width);
    }
    const ticketPlacement = await ev(`(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const ticket = box(".pm-ticket");
      const menu = box(".pm-experience__details > section");
      const reviews = box(".pm-experience__review-heading");
      return { beside: ticket.left >= menu.right, between: ticket.top >= menu.bottom && ticket.bottom <= reviews.top };
    })()`);
    assert.equal(width === mobileWidth ? ticketPlacement.between : ticketPlacement.beside, true, 'booking ticket at ' + width);
    if (process.env.PM_QA_DIR) {
      const shot = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      fs.writeFileSync(path.join(process.env.PM_QA_DIR, 'experience-' + width + '.png'), Buffer.from(shot.data, 'base64'));
    }
  }
  assert.equal(await ev('document.querySelector(".pm-ticket__guests button").disabled'),true);
  await ev('{const n=document.querySelector("#party-size");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(n,"5");n.dispatchEvent(new Event("input",{bubbles:true}));}');
  await until('document.querySelector(".pm-ticket [type=submit]").disabled && !!document.querySelector("#guest-limit")');
  assert.equal(bookingAttempts,0);
  await ev('{const n=document.querySelector("#party-size");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(n,"1");n.dispatchEvent(new Event("input",{bubbles:true}));}');
  await until('!document.querySelector(".pm-ticket [type=submit]").disabled');
  await ev('document.querySelector(".pm-ticket__guests button:last-child").click()');
  assert.equal(await ev('document.querySelector("[name=partySize]").value'), '2');
  assert.match(await ev('document.querySelector(".pm-ticket__total strong").textContent'), /^10(?:,00)?\s*€/);
  await ev('document.querySelector(".pm-ticket__guests button").click()');
  assert.equal(await ev('document.querySelector("[name=partySize]").value'), '1');
  await ev('document.querySelector(".pm-experience__review-pages .pm-button").click()');
  await until('document.querySelectorAll(".pm-experience__reviews article").length===2');
  assert.equal(reviewQuery.offset,'4');
  await ev('{ const sort=document.querySelector(".pm-experience__review-heading select");sort.value="lowest";sort.dispatchEvent(new Event("change",{bubbles:true})); }');
  await until('document.querySelector(".pm-experience__stars")?.getAttribute("aria-label")==="3 sur 5"');
  assert.deepEqual(reviewQuery, {role:"host",sort:"lowest",offset:"0",limit:"4"});
  await ev('document.querySelector(".pm-ticket__guests button:last-child").click()');
  await ev('document.querySelector(".pm-ticket [value=later]").click()');
  await until('document.querySelector("[name=partySize]").value==="1"');
  assert.equal(await ev('document.querySelector(".pm-ticket__guests button:last-child").disabled'),true);
  assert.match(await ev('document.querySelector(".pm-ticket__total strong").textContent'), /^5(?:,00)?\s*€/);
  bookingConflict=true;
  await ev('document.querySelector(".pm-ticket form").requestSubmit()');
  await until('document.querySelector(".pm-ticket [role=alert]")?.textContent.includes("complet")');
  bookingConflict=false;
  card.slots[0].remainingPlaces=0;
  card.slots[1].remainingPlaces=0;
  await ev('document.querySelector(".pm-ticket button.pm-history__link").click()');
  await until('document.querySelector(".pm-ticket [role=status]")?.textContent.includes("Aucun créneau disponible")');
  assert.equal(await ev('document.querySelector(".pm-ticket form")'),null);
  card.slots[0].remainingPlaces=4;
  await ev('document.querySelector(".pm-ticket button.pm-history__link").click()');
  await until('document.querySelectorAll(".pm-ticket [name=slot]").length===1');
  let releaseBookingRejection;
  bookingRejectionGate = new Promise(resolve => { releaseBookingRejection = resolve; });
  try {
    try {
      await ev('document.querySelector(".pm-ticket form").requestSubmit()');
      await until('document.querySelector(".pm-ticket button[type=submit]")?.textContent.includes("Envoi")');
      assert.equal(await ev('document.querySelector(".pm-ticket button[type=submit]").matches(":disabled")'), true);
    } finally {
      releaseBookingRejection();
    }
    await until('!!document.querySelector(".pm-ticket [role=alert]")');
  } finally {
    bookingRejectionGate = null;
  }
  assert.equal(booking, null, 'a rejected booking creates no reservation');
  assert.equal(await ev('document.querySelector(".pm-ticket input[name=slot]:checked").value'), slotId);
  await ev('document.querySelector(".pm-ticket form").requestSubmit()');
  await until('document.querySelector(".pm-ticket [role=status]")?.textContent.includes("Demande envoyée")');
  assert.equal(booking.partySize, 1);
  assert.equal(await ev('document.querySelector(".pm-ticket__meal").textContent.includes("44444444")'),true);
  const attempts = bookingAttempts;
  await ev('document.querySelector(".pm-ticket form").requestSubmit()');
  assert.equal(await ev('document.querySelector(".pm-ticket button[type=submit]").disabled'),true);
  assert.equal(bookingAttempts,attempts,'a second submission must not create another booking');
  await go('mes-repas/invite'); await until('!!document.querySelector("[name=share]")');
  assert.equal(await ev('document.querySelector(".pm-history__confirmed").textContent.trim()'), 'En attente');
  assert.equal(await ev(`document.querySelector('.pm-history__booking a[href^="#/experience/"]').getAttribute('href')`), '#/experience/' + hostId + '/' + contextId);
  assert.equal(await ev(`document.querySelector('.pm-history__booking a[href^="#/messages/"]').getAttribute('href')`),'#/messages/' + hostId);
  if (process.env.PM_QA_DIR) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    const shot = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(path.join(process.env.PM_QA_DIR, 'reservation-pending.png'), Buffer.from(shot.data, 'base64'));
  }
  booking.status = 'accepted';
  booking.address = { street: '12 rue de test', postalCode: '38000', city: 'Grenoble', instructions: 'Interphone test' };
  await cmd('Page.reload');
  await until('document.body.textContent.includes("Confirmé")');
  assert.equal(await ev('document.querySelector("address").textContent.includes("12 rue de test")'), true);
  await ev('[...document.querySelectorAll("button")].find(button=>button.textContent.includes("Payer avec mon portefeuille")).click()');
  await until('document.body.textContent.includes("Paiement enregistré :")');
  assert.equal(guestPaymentRequests,1);
  assert.equal(booking.paymentIntentStatus,'paid');
  assert.equal(await ev('document.querySelectorAll(".pm-history__booking-controls").length'),1,'one set of actions per reservation');
  await captureAudit('meals-guest-accepted');
  await ev('document.querySelector(".pm-history__cancellation > details").open=true');
  await until('!!document.querySelector("[name=share]")');
  assert.equal(await ev('document.querySelector("[name=share]").checked'), false);
  await ev('document.querySelector(".pm-history__cancel").open=true;[...document.querySelectorAll("button")].find(button=>button.textContent.includes("Confirmer l’annulation")).click()');
  await until('!document.querySelector("[name=status]") && document.body.textContent.includes("Annulée")');
  assert.equal(booking.status, 'cancelled');
  await until('document.querySelector(".pm-history__refund")?.textContent.includes("5,00")');
  for (const width of [1440,mobileWidth]) { await cmd('Emulation.setDeviceMetricsOverride', { width,height:900,deviceScaleFactor:1,mobile:false }); assert.equal(await ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0); }
  booking = {...booking,status:'accepted',startsAt:new Date(Date.now()-3600000).toISOString(),paymentIntentStatus:'none',refundedCents:0};
  await cmd('Page.reload');
  await until('document.querySelector(".pm-history__manage")?.textContent.includes("Régler ma réservation")');
  assert.equal(await ev('document.body.textContent.includes("Noter l’hôte")'),false);
  await ev('document.querySelector(".pm-history__manage").open=true;[...document.querySelectorAll(".pm-history__manage button")].find(b=>b.textContent.includes("Payer avec mon portefeuille")).click()');
  await until('document.body.textContent.includes("Noter l’hôte")');
  assert.equal(guestPaymentRequests,2);
  failure = true; await go('explorer'); await until('!!document.querySelector("[role=alert]")');
  failure = false; await ev('[...document.querySelectorAll("button")].find(b=>b.textContent==="Réessayer").click()'); await until('document.body.textContent.includes("Repas de test")');
  assert.equal(await ev('document.querySelector("#account-navigation").hidden'), true);
  await ev('document.querySelector("[aria-controls=account-navigation]").click()');
  assert.equal(await ev('document.querySelector("#account-navigation").hidden'), false);
  await ev('document.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape",bubbles:true}))');
  assert.equal(await ev('document.querySelector("#account-navigation").hidden'), true);
  await ev('document.querySelector("[aria-controls=account-navigation]").click()');
  await ev('[...document.querySelectorAll("button")].find(b=>b.textContent==="Se déconnecter").click()');
  await until(`!!document.querySelector('a[href="/auth/login"]')`);
  await go('mes-repas/invite'); await until('document.body.textContent.includes("Connectez-vous pour continuer")');
  assert.equal(loggedIn, false);
  for (const route of ['mentions-legales','confidentialite','cgu','charte-hote']) {
    await go(route);
    await until('!!document.querySelector(".pm-legal h1")');
    assert.equal(await ev('document.querySelector(".pm-legal nav [aria-current=page]").getAttribute("href")'), '#/' + route);
    assert.equal(await ev('document.querySelectorAll(".pm-footer__legal a").length'),5);
    for (const width of [1440,mobileWidth]) {
      await cmd('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
      assert.equal(await ev('document.documentElement.scrollWidth-document.documentElement.clientWidth'),0,route + ' at ' + width);
      if (process.env.PM_QA_DIR && route === 'confidentialite') {
        const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
        fs.writeFileSync(path.join(process.env.PM_QA_DIR,'privacy-' + width + '.png'),Buffer.from(shot.data,'base64'));
      }
    }
  }
  await go('devenir-hote');
  await until('!!document.querySelector(".pm-host__start")');
  await ev('document.querySelector(".pm-host__start").click()');
  await until('!!document.querySelector(".pm-login__actions a")');
  assert.equal(await ev('window.location.href'), origin + '/#/connexion');
  assert.equal(loggedIn, false);
  await captureAudit('login');
  await ev('document.querySelector(".pm-login__actions a").click()');
  await until('document.body.textContent.includes("Candidature enregistrée !")');
  assert.equal(await ev('window.location.hash'),'#/candidature','login preserves host application intent');
  await ev('document.querySelector("[aria-controls=account-navigation]").click()');
  await ev('[...document.querySelectorAll("button")].find(button => button.textContent==="Se déconnecter").click()');
  await until(`!!document.querySelector('a[href="/auth/login"]')`);
  assert.equal(loggedIn,false);
  await cmd('Page.navigate',{url:origin+'/?auth_error=invalid_login#/connexion'});
  await until('document.body.textContent.includes("La connexion n’a pas abouti")');
  assert.equal(await ev('document.querySelector(".pm-login h1").textContent'),'Connexion');
  assert.equal(await ev(`document.querySelector('.pm-login a[href="/auth/login"]').textContent.trim()`),'Se connecter');
  assert.equal(await ev('window.location.search'),'');
  await captureAudit('login-error');
  await cmd('Page.navigate',{url:origin+'/?auth_error=email_not_verified#/connexion'});
  await until('document.body.textContent.includes("Vérifiez votre adresse e-mail")');
  assert.equal(await ev('window.location.search'),'');
  assert.equal(await ev(`document.querySelector('.pm-login a[href="/auth/login"]').textContent.trim()`),'Se connecter');
  await ev(`document.querySelector('.pm-login a[href="/auth/login"]').click()`);
  await until('!!document.querySelector("#accueil [aria-controls=account-navigation]")');
  await go('mon-profil/invite');
  await until('!!document.querySelector(".pm-account-data")');
  await cmd('Emulation.setDeviceMetricsOverride',{width:320,height:680,deviceScaleFactor:2,mobile:true});
  await ev(`{
    const createURL = URL.createObjectURL;
    let download;
    URL.createObjectURL = blob => {
      download = blob;
      return createURL(blob);
    };
    document.addEventListener('click', async function intercept(event) {
      const link = event.target;
      if (!link.matches('a[download]')) return;
      event.preventDefault();
      document.removeEventListener('click',intercept);
      URL.createObjectURL = createURL;
      window.testExport = {name:link.download, type:download.type, data:JSON.parse(await download.text())};
    });
    const button = document.querySelector('.pm-account-data button');
    button.click(); button.click();
  }`);
  await until('!!window.testExport');
  assert.equal(exportRequests,1);
  assert.deepEqual(await ev('window.testExport'), {name:'platemate.json',type:'application/json',data:{id:'fixture-user',email:'test@example.invalid',profile}});
  await ev('document.querySelector(".pm-account-data button[aria-expanded]").focus()');
  await pressKey('Enter',13);
  await until('document.activeElement?.name==="deleteConfirmation"');
  assert.equal(await ev('document.querySelector("#account-deletion-warning strong").textContent'),'test@example.invalid');
  assert.equal(await ev('document.documentElement.scrollWidth'),320);
  await cmd('Input.insertText',{text:'supprimer'});
  assert.equal(await ev('document.querySelector(".pm-account-data [type=submit]").disabled'),true);
  await pressKey('Escape',27);
  await until('document.activeElement.matches(".pm-account-data button[aria-expanded=false]")');
  await pressKey('Enter',13);
  await until('document.activeElement?.name==="deleteConfirmation" && !document.activeElement.value');
  assert.equal(deleteRequests,0);
  await cmd('Input.insertText',{text:'SUPPRIMER'});
  await pressKey('Enter',13);
  await until('document.querySelector(".pm-account-data [role=alert]")?.textContent.includes("opération financière")');
  assert.equal(deleteRequests,1);
  assert.equal(loggedIn,true);
  assert.equal(await ev('document.querySelector(".pm-account-data [type=submit]").disabled'),true);
  financialOperationPending = false;
  const previousLogouts = logoutRequests;
  await ev('document.querySelector("[name=deleteConfirmation]").focus()');
  await cmd('Input.insertText',{text:'SUPPRIMER'});
  await ev('{const button=document.querySelector(".pm-account-data [type=submit]");button.click();button.click();}');
  await until('window.location.hash==="#accueil" && !!document.querySelector("#accueil")');
  assert.equal(deleteRequests,2);
  assert.equal(logoutRequests,previousLogouts);
  assert.equal(loggedIn,false);
  await go('mon-profil/invite');
  await until('document.body.textContent.includes("Connectez-vous pour continuer")');
  console.log('PASS: protected route, cookie refresh, profile persistence, host application/drafts/consent/return intent, explorer, booking, private consent, cancellation, responsive layout, error recovery, logout, account export and deletion (API fixture).');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { ws?.close(); browser?.kill(); web?.kill(); backend.closeAllConnections(); backend.close(); });

