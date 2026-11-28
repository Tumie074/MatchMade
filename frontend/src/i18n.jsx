// Language support: English, isiZulu, Sesotho, Afrikaans.
// Translations cover the landing page, start screens, navigation, Home header and Settings.
// Translations were drafted for the hackathon: ask a first-language speaker to check them before launch.
import { useSyncExternalStore } from 'react';

export const LANGS = [
  { code: 'en', name: 'English' },
  { code: 'zu', name: 'isiZulu' },
  { code: 'st', name: 'Sesotho' },
  { code: 'af', name: 'Afrikaans' },
];

const KEY = 'mm-lang';
let lang = (() => { try { return localStorage.getItem(KEY) || 'en'; } catch { return 'en'; } })();
const subs = new Set();
if (typeof document !== 'undefined') document.documentElement.lang = lang;

export function setLang(code) {
  lang = code;
  try { localStorage.setItem(KEY, code); } catch { /* storage blocked */ }
  document.documentElement.lang = code;
  subs.forEach((f) => f());
}
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

const D = {
  en: {
    'nav.home': 'Home', 'nav.calendar': 'Calendar', 'nav.path': 'My path', 'nav.applied': 'Applied', 'nav.me': 'Me', 'nav.signout': 'Sign out',
    'lp.how': 'How it works', 'lp.features': 'Features', 'lp.faq': 'Questions', 'lp.login': 'Log in', 'lp.getMatched': 'Get matched',
    'hero.eyebrow': 'A fairer way to find opportunities',
    'hero.h1a': 'See every door', 'hero.h1b': "that's already open to you.",
    'hero.lead': 'Enter your details once. Match Made checks every job, learnership and bursary against your profile, tells you why, and never lets a scammer near you.',
    'hero.cta1': "Get matched, it's free", 'hero.cta2': "See Thandi's matches",
    'approach.eyebrow': 'Our approach',
    'approach.text': "Finding work shouldn't feel like knocking on closed doors. We read the rules for you, show exactly what's missing, and keep the scammers out.",
    'how.h': 'One profile. Every rule, checked for you.',
    'how.p': 'Adverts hide their rules in long PDFs. We pull them out, check them against your profile, and show you the reason for every yes and every no.',
    'how.t1': 'Fill in your profile once, in about 3 minutes', 'how.t2': 'See what you qualify for, and why', 'how.t3': 'Find the one short course that opens the most doors',
    'how.btn': 'Build my profile',
    'feat.eyebrow': 'What you get', 'feat.h': 'Small steps. Real doors.',
    'feat.p': "No guessing, no wasted data on adverts you can't apply for. Just the opportunities that fit you, and a clear next step for the ones that almost do.",
    'f1.h': 'Honest matching', 'f1.p': 'Yes, no or "check this" for every rule, never a vague score.',
    'f2.h': 'The next best step', 'f2.p': 'We rank short courses by how many doors they open, then by cost.',
    'f3.h': 'Reasons you can see', 'f3.p': 'Every decision shows its working, so you can trust it or fix it.',
    'bento.h': 'Safer searching starts with the whole picture.', 'bento.btn': 'Start now',
    'scam.h': 'Scam shield', 'scam.p': 'Adverts that ask for money are caught before they reach you.',
    'dead.h': 'Deadlines', 'dead.p': 'Reminders 7, 3 and 1 day before closing.',
    'docs.h': 'Documents', 'docs.p': 'We tell you when a certified copy is too old.',
    'path.h': 'Your path to a goal', 'path.p': 'Pick a goal like cloud engineer. See which doors open with each step.',
    'faq.eyebrow': 'Good to know', 'faq.h': 'Questions before you begin?',
    'faq.items': [
      ['Who is Match Made for?', 'Young South Africans looking for jobs, learnerships, bursaries, internships, hackathons and funding. It is built to work on a cheap phone with little data.'],
      ['How do you decide what I qualify for?', 'Every advert is turned into clear rules: field of study, NQF level, average, age, location, experience. We check your profile against each rule and show you a yes, a no, or "check this", with the reason.'],
      ['Does it cost anything?', 'No. Match Made is free for young people. Any advert that asks you to pay a fee to apply is flagged and blocked before it reaches you.'],
      ['What happens to my personal information?', 'We follow POPIA. We never store your ID number, we only share with partners if you say yes, and you can delete your account at any time.'],
      ['Does Match Made apply for me?', 'No. We show you what is open, what is missing and when it closes. You apply on the official site, so you stay in control.'],
    ],
    'cta.eyebrow': 'Your next step starts here', 'cta.h1': "You don't have to apply", 'cta.h2': 'for everything today.',
    'cta.p': 'Just the ones that are open to you.', 'cta.have': 'Already have an account?',
    'demo.title': 'Try the demo', 'demo.thandi': 'Continue as Thandi', 'demo.recruiter': 'Recruiter portal', 'demo.admin': 'Admin review queue', 'demo.reset': 'Reset demo data',
    'demo.noteDemo': 'Demo mode: fictional organisations modelled on real South African adverts.',
    'demo.noteLive': 'Connected to the Match Made API: real matching, real database.',
    'ft.explore': 'Explore', 'ft.partners': 'For partners', 'ft.post': 'Post an opportunity', 'ft.verify': 'Verify adverts',
    'ft.data': 'Your data', 'ft.popia': 'POPIA compliant', 'ft.noid': 'No ID numbers stored', 'ft.built': 'Built at',
    'ft.small': 'Match Made never applies on your behalf and never charges young people.',
    'auth.signup': ['Step 1 of 3', 'Your doors start here.', 'One profile, checked against every advert. Free, and it takes about 3 minutes.'],
    'auth.login': ['Welcome back', 'Your matches are waiting.', 'Pick up where you left off: new matches, closing dates and reminders.'],
    'auth.consent': ['Step 2 of 3', 'Your data stays yours.', 'We follow POPIA. No ID numbers, no sharing without your yes, delete any time.'],
    'auth.profile': ['Step 3 of 3', 'Tell us once. We check the rest.', 'Every field is used only to check the rules in adverts. Nothing else.'],
    'auth.edit': ['Your profile', 'Keep it current, keep it honest.', 'Change anything here and your matches update straight away.'],
    'auth.small': 'Match Made never applies on your behalf and never charges young people.',
    'home.hello': 'Hello', 'home.saved': 'Your saved list',
    'home.qualify1': 'You qualify for 1 opportunity', 'home.qualifyN': 'You qualify for {n} opportunities', 'home.oneAway': '{n} one rule away',
    'set.profile': 'My profile', 'set.edit': 'Edit', 'set.reminders': 'Closing-date reminders', 'set.data': 'Your data (POPIA)', 'set.language': 'Language',
    'set.languageNote': 'Some screens are still in English while we finish the translations.',
    'lang.label': 'Language',
  },
  zu: {
    'nav.home': 'Ekhaya', 'nav.calendar': 'Ikhalenda', 'nav.path': 'Indlela yami', 'nav.applied': 'Izicelo', 'nav.me': 'Mina', 'nav.signout': 'Phuma',
    'lp.how': 'Kusebenza kanjani', 'lp.features': 'Izici', 'lp.faq': 'Imibuzo', 'lp.login': 'Ngena', 'lp.getMatched': 'Qala manje',
    'hero.eyebrow': 'Indlela elungile yokuthola amathuba',
    'hero.h1a': 'Bona yonke iminyango', 'hero.h1b': 'esevulekele wena kakade.',
    'hero.lead': 'Faka imininingwane yakho kanye nje. I-Match Made ihlola yonke imisebenzi, ama-learnership nama-bursary iqhathanisa nephrofayela yakho, ikutshele ukuthi kungani, futhi ayivumeli abakhwabanisi basondele kuwe.',
    'hero.cta1': 'Qala manje, kumahhala', 'hero.cta2': 'Bona amathuba kaThandi',
    'approach.eyebrow': 'Indlela yethu',
    'approach.text': 'Ukufuna umsebenzi akufanele kuzwakale njengokungqongqoza eminyango evaliwe. Sikufundela imithetho, sikukhombise ngqo okushodayo, futhi sigcina abakhwabanisi kude.',
    'how.h': 'Iphrofayela eyodwa. Yonke imithetho ihlolelwe wena.',
    'how.p': 'Izikhangiso zifihla imithetho yazo kuma-PDF amade. Siyayikhipha, siyiqhathanise nephrofayela yakho, futhi sikukhombise isizathu sayo yonke impendulo ethi yebo noma cha.',
    'how.t1': 'Gcwalisa iphrofayela yakho kanye, cishe imizuzu emi-3', 'how.t2': 'Bona ofanelekela kukho, nokuthi kungani', 'how.t3': 'Thola isifundo esifushane esivula iminyango eminingi',
    'how.btn': 'Yakha iphrofayela yami',
    'feat.eyebrow': 'Okutholayo', 'feat.h': 'Izinyathelo ezincane. Iminyango yangempela.',
    'feat.p': 'Akukho ukuqagela, akukho ukumosha idatha ezikhangisweni ongeke ufake isicelo kuzo. Amathuba akufanele kuphela, nesinyathelo esilandelayo esicacile kulawo acishe akufanele.',
    'f1.h': 'Ukufanisa okuthembekile', 'f1.p': 'Yebo, cha noma "hlola lokhu" kuwo wonke umthetho, hhayi amaphuzu angacacile.',
    'f2.h': 'Isinyathelo esilandelayo esingcono', 'f2.p': 'Sihlela izifundo ezifushane ngokuthi zivula iminyango emingaki, bese kuba yizindleko.',
    'f3.h': 'Izizathu ozibonayo', 'f3.p': 'Sonke isinqumo sikhombisa ukuthi sifike kanjani kuso, ukuze usethembe noma usilungise.',
    'bento.h': 'Ukusesha okuphephile kuqala ngokubona isithombe sonke.', 'bento.btn': 'Qala manje',
    'scam.h': 'Isivikelo sokukhwabanisa', 'scam.p': 'Izikhangiso ezicela imali ziyabanjwa ngaphambi kokuthi zifike kuwe.',
    'dead.h': 'Izinsuku zokuvala', 'dead.p': 'Izikhumbuzo izinsuku ezi-7, ezi-3 nolu-1 ngaphambi kokuvala.',
    'docs.h': 'Amadokhumenti', 'docs.p': 'Sikutshela uma ikhophi eqinisekisiwe isindala kakhulu.',
    'path.h': 'Indlela eya emgomweni wakho', 'path.p': 'Khetha umgomo onjengonjiniyela we-cloud. Bona ukuthi yimiphi iminyango evuleka ngesinyathelo ngasinye.',
    'faq.eyebrow': 'Okuhle ukukwazi', 'faq.h': 'Unemibuzo ngaphambi kokuqala?',
    'faq.items': [
      ['I-Match Made eyabani?', 'Eyentsha yaseNingizimu Afrika efuna imisebenzi, ama-learnership, ama-bursary, ama-internship, ama-hackathon noxhaso. Yakhelwe ukusebenza ocingweni olushibhile olunedatha encane.'],
      ['Ninquma kanjani ukuthi ngifanelekela ini?', 'Sonke isikhangiso siguqulwa sibe yimithetho ecacile: umkhakha wezifundo, izinga le-NQF, isilinganiso, iminyaka, indawo, isipiliyoni. Sihlola iphrofayela yakho kuwo wonke umthetho bese sikukhombisa yebo, cha, noma "hlola lokhu", kanye nesizathu.'],
      ['Kukhokhelwa yini?', 'Cha. I-Match Made imahhala entsheni. Noma yisiphi isikhangiso esicela ukuthi ukhokhe imali ukuze ufake isicelo siyaphawulwa futhi sivinjwe ngaphambi kokuthi sifike kuwe.'],
      ['Kwenzekani ngemininingwane yami?', 'Silandela i-POPIA. Asiyigcini inombolo yakho kamazisi, sabelana nabalingani kuphela uma uvuma, futhi ungasusa i-akhawunti yakho noma nini.'],
      ['Ingabe i-Match Made ifaka isicelo esikhundleni sami?', 'Cha. Sikukhombisa okuvulekile, okushodayo nokuthi kuvala nini. Ufaka isicelo kuwebhusayithi esemthethweni, ngakho uhlala ulawula.'],
    ],
    'cta.eyebrow': 'Isinyathelo sakho esilandelayo siqala lapha', 'cta.h1': 'Akudingeki ufake isicelo', 'cta.h2': 'kukho konke namuhla.',
    'cta.p': 'Kulawo akuvulekele kuphela.', 'cta.have': 'Usunayo i-akhawunti?',
    'demo.title': 'Zama idemo', 'demo.thandi': 'Qhubeka njengoThandi', 'demo.recruiter': 'Iphothali yabaqashi', 'demo.admin': 'Uhlu lokubuyekeza lomlawuli', 'demo.reset': 'Setha kabusha idatha yedemo',
    'demo.noteDemo': 'Imodi yedemo: izinhlangano eziqanjiwe ezilingiswe ngezikhangiso zangempela zaseNingizimu Afrika.',
    'demo.noteLive': 'Ixhunywe ku-API ye-Match Made: ukufanisa kwangempela, idathabheyisi yangempela.',
    'ft.explore': 'Hlola', 'ft.partners': 'Abalingani', 'ft.post': 'Faka ithuba', 'ft.verify': 'Qinisekisa izikhangiso',
    'ft.data': 'Idatha yakho', 'ft.popia': 'Ihambisana ne-POPIA', 'ft.noid': 'Asigcini zinombolo zikamazisi', 'ft.built': 'Yakhelwe ku',
    'ft.small': 'I-Match Made ayikaze ifake isicelo esikhundleni sakho futhi ayikaze ikhokhise intsha.',
    'auth.signup': ['Isinyathelo 1 kwezi-3', 'Iminyango yakho iqala lapha.', 'Iphrofayela eyodwa, ihlolwe kuzo zonke izikhangiso. Mahhala, futhi kuthatha cishe imizuzu emi-3.'],
    'auth.login': ['Siyakwamukela futhi', 'Amathuba akho akulindile.', 'Qhubeka lapho ugcine khona: amathuba amasha, izinsuku zokuvala nezikhumbuzo.'],
    'auth.consent': ['Isinyathelo 2 kwezi-3', 'Idatha yakho ihlala ingeyakho.', 'Silandela i-POPIA. Azikho izinombolo zikamazisi, akukho ukwabelana ngaphandle kwemvume yakho, susa noma nini.'],
    'auth.profile': ['Isinyathelo 3 kwezi-3', 'Sitshele kanye. Sizohlola okunye.', 'Yonke imininingwane lapha isetshenziselwa ukuhlola imithetho yezikhangiso kuphela. Akukho okunye.'],
    'auth.edit': ['Iphrofayela yakho', 'Yigcine isesikhathini, yigcine iyiqiniso.', 'Shintsha noma yini lapha futhi amathuba akho azovuselelwa ngokushesha.'],
    'auth.small': 'I-Match Made ayikaze ifake isicelo esikhundleni sakho futhi ayikaze ikhokhise intsha.',
    'home.hello': 'Sawubona', 'home.saved': 'Uhlu lwakho olugciniwe',
    'home.qualify1': 'Ufanelekela ithuba eli-1', 'home.qualifyN': 'Ufanelekela amathuba angu-{n}', 'home.oneAway': '{n} kusele umthetho owodwa',
    'set.profile': 'Iphrofayela yami', 'set.edit': 'Hlela', 'set.reminders': 'Izikhumbuzo zezinsuku zokuvala', 'set.data': 'Idatha yakho (POPIA)', 'set.language': 'Ulimi',
    'set.languageNote': 'Ezinye izikrini zisesesiNgisini ngenkathi siqeda ukuhumusha.',
    'lang.label': 'Ulimi',
  },
  st: {
    'nav.home': 'Hae', 'nav.calendar': 'Almanaka', 'nav.path': 'Tsela ya ka', 'nav.applied': 'Dikopo', 'nav.me': 'Nna', 'nav.signout': 'Tswa',
    'lp.how': 'Kamoo e sebetsang', 'lp.features': 'Dikarolo', 'lp.faq': 'Dipotso', 'lp.login': 'Kena', 'lp.getMatched': 'Qala hona jwale',
    'hero.eyebrow': 'Tsela e lokileng ya ho fumana menyetla',
    'hero.h1a': 'Bona monyako o mong le o mong', 'hero.h1b': 'o seng o o buletswe.',
    'hero.lead': 'Kenya dintlha tsa hao hang feela. Match Made e hlahloba mosebetsi o mong le o mong, di-learnership le di-bursary kgahlanong le profaele ya hao, e o bolelle hore hobaneng, mme ha e dumelle batho ba maqheka ho o atamela.',
    'hero.cta1': 'Qala hona jwale, mahala', 'hero.cta2': 'Bona menyetla ya Thandi',
    'approach.eyebrow': 'Mokgwa wa rona',
    'approach.text': 'Ho batla mosebetsi ha hoa lokela ho ikutlwa jwalo ka ho kokota mamating a kwetsweng. Re o balla melao, re o bontshe hantle se haellang, mme re thibela batho ba maqheka.',
    'how.h': 'Profaele e le nngwe. Melao yohle e hlahlobilwe bakeng sa hao.',
    'how.p': 'Dipapatso di pata melao ya tsona ka hara di-PDF tse telele. Re a e ntsha, re e bapise le profaele ya hao, mme re o bontshe lebaka la karabo e nngwe le e nngwe ya E kapa Tjhe.',
    'how.t1': 'Tlatsa profaele ya hao hang, ka metsotso e ka bang 3', 'how.t2': 'Bona hore na o tshwanelwa ke eng, le hore hobaneng', 'how.t3': 'Fumana thupelo e kgutshwane e bulang menyako e mengata',
    'how.btn': 'Etsa profaele ya ka',
    'feat.eyebrow': 'Seo o se fumanang', 'feat.h': 'Mehato e menyenyane. Menyako ya nnete.',
    'feat.p': 'Ha ho ho hakanya, ha ho ho senya data ka dipapatso tseo o ke keng wa etsa kopo ho tsona. Feela menyetla e o tshwanelang, le mohato o latelang o hlakileng bakeng sa e batlang e o tshwanela.',
    'f1.h': 'Ho bapisa ka botshepehi', 'f1.p': 'E, Tjhe kapa "hlahloba sena" bakeng sa molao o mong le o mong, eseng dintlha tse sa hlakang.',
    'f2.h': 'Mohato o latelang o molemo', 'f2.p': 'Re hlophisa dithupelo tse kgutshwane ho ya ka hore na di bula menyako e mekae, ebe ho ya ka ditjeo.',
    'f3.h': 'Mabaka ao o a bonang', 'f3.p': 'Qeto e nngwe le e nngwe e bontsha kamoo e fihlilweng ka teng, e le hore o ka e tshepa kapa wa e lokisa.',
    'bento.h': 'Ho batla ka polokeho ho qala ka ho bona setshwantsho sohle.', 'bento.btn': 'Qala hona jwale',
    'scam.h': 'Tshireletso kgahlanong le maqheka', 'scam.p': 'Dipapatso tse kopang tjhelete di a tshwarwa pele di fihla ho wena.',
    'dead.h': 'Matsatsi a ho kwala', 'dead.p': 'Dikgopotso matsatsi a 7, a 3 le le 1 pele ho kwalwa.',
    'docs.h': 'Ditokomane', 'docs.p': 'Re o tsebisa ha kopi e netefaditsweng e se e le ya kgale haholo.',
    'path.h': 'Tsela ya hao e yang sepheong', 'path.p': 'Kgetha sepheo jwalo ka moenjiniere wa cloud. Bona hore na ke menyako efe e bulehang ka mohato o mong le o mong.',
    'faq.eyebrow': 'Ho molemo ho tseba', 'faq.h': 'O na le dipotso pele o qala?',
    'faq.items': [
      ['Match Made ke ya mang?', 'Ke ya batjha ba Afrika Borwa ba batlang mesebetsi, di-learnership, di-bursary, di-internship, di-hackathon le tshehetso ya ditjhelete. E etseditswe ho sebetsa fonong e theko e tlase e nang le data e nyane.'],
      ['Le etsa qeto jwang hore na ke tshwanelwa ke eng?', 'Papatso e nngwe le e nngwe e fetolwa melao e hlakileng: lefapha la dithuto, boemo ba NQF, karolelano, dilemo, sebaka, boiphihlelo. Re hlahloba profaele ya hao kgahlanong le molao o mong le o mong mme re o bontshe E, Tjhe, kapa "hlahloba sena", le lebaka.'],
      ['Na e a lefellwa?', 'Tjhe. Match Made ke mahala ho batjha. Papatso efe kapa efe e o kopang ho lefa tjhelete ho etsa kopo e a tshwauwa mme e thibelwe pele e fihla ho wena.'],
      ['Ho etsahalang ka dintlha tsa ka tsa botho?', 'Re latela POPIA. Ha re boloke nomoro ya hao ya boitsebiso, re arolelana le balekane feela ha o dumela, mme o ka hlakola akhaonto ya hao neng kapa neng.'],
      ['Na Match Made e etsa kopo bakeng sa ka?', 'Tjhe. Re o bontsha se bulehileng, se haellang le hore na se kwalwa neng. O etsa kopo webosaeteng ya semmuso, kahoo o dula o laola.'],
    ],
    'cta.eyebrow': 'Mohato wa hao o latelang o qala mona', 'cta.h1': 'Ha o a tlameha ho etsa kopo', 'cta.h2': 'ho tsohle kajeno.',
    'cta.p': 'Feela ho tse o buletsweng tsona.', 'cta.have': 'O se o na le akhaonto?',
    'demo.title': 'Leka demo', 'demo.thandi': 'Tswela pele jwalo ka Thandi', 'demo.recruiter': 'Portale ya bahiri', 'demo.admin': 'Lethathamo la tlhahlobo la motsamaisi', 'demo.reset': 'Qala data ya demo botjha',
    'demo.noteDemo': 'Mokgwa wa demo: mekgatlo e iqapetsweng e etsisang dipapatso tsa nnete tsa Afrika Borwa.',
    'demo.noteLive': 'E hoketswe ho API ya Match Made: ho bapisa ha nnete, database ya nnete.',
    'ft.explore': 'Batlisisa', 'ft.partners': 'Bakeng sa balekane', 'ft.post': 'Kenya monyetla', 'ft.verify': 'Netefatsa dipapatso',
    'ft.data': 'Data ya hao', 'ft.popia': 'E latela POPIA', 'ft.noid': 'Ha re boloke dinomoro tsa ID', 'ft.built': 'E entswe ho',
    'ft.small': 'Match Made ha e ke e etsa kopo bakeng sa hao mme ha e ke e lefisa batjha.',
    'auth.signup': ['Mohato wa 1 ho a 3', 'Menyako ya hao e qala mona.', 'Profaele e le nngwe, e hlahlobilwe kgahlanong le dipapatso tsohle. Mahala, mme e nka metsotso e ka bang 3.'],
    'auth.login': ['Re o amohela hape', 'Menyetla ya hao e a o emela.', 'Tswela pele moo o emisitseng teng: menyetla e metjha, matsatsi a ho kwala le dikgopotso.'],
    'auth.consent': ['Mohato wa 2 ho a 3', 'Data ya hao e dula e le ya hao.', 'Re latela POPIA. Ha ho dinomoro tsa ID, ha ho ho arolelana ntle le tumello ya hao, hlakola neng kapa neng.'],
    'auth.profile': ['Mohato wa 3 ho a 3', 'Re bolelle hang. Re tla hlahloba tse ding.', 'Ntlha e nngwe le e nngwe mona e sebediswa feela ho hlahloba melao ya dipapatso. Ha ho letho le leng.'],
    'auth.edit': ['Profaele ya hao', 'E boloke e le ya jwale, e boloke e le ya nnete.', 'Fetola eng kapa eng mona mme menyetla ya hao e tla ntjhafatswa hang hang.'],
    'auth.small': 'Match Made ha e ke e etsa kopo bakeng sa hao mme ha e ke e lefisa batjha.',
    'home.hello': 'Dumela', 'home.saved': 'Lenane la hao le bolokilweng',
    'home.qualify1': 'O tshwanelwa ke monyetla o 1', 'home.qualifyN': 'O tshwanelwa ke menyetla e {n}', 'home.oneAway': '{n} di hloka molao o le mong feela',
    'set.profile': 'Profaele ya ka', 'set.edit': 'Fetola', 'set.reminders': 'Dikgopotso tsa matsatsi a ho kwala', 'set.data': 'Data ya hao (POPIA)', 'set.language': 'Puo',
    'set.languageNote': 'Dikgaolo tse ding di sa ntse di le ka Senyesemane ha re ntse re qeta phetolelo.',
    'lang.label': 'Puo',
  },
  af: {
    'nav.home': 'Tuis', 'nav.calendar': 'Kalender', 'nav.path': 'My pad', 'nav.applied': 'Aansoeke', 'nav.me': 'Ek', 'nav.signout': 'Meld af',
    'lp.how': 'Hoe dit werk', 'lp.features': 'Kenmerke', 'lp.faq': 'Vrae', 'lp.login': 'Meld aan', 'lp.getMatched': 'Kry jou passings',
    'hero.eyebrow': "'n Regverdiger manier om geleenthede te vind",
    'hero.h1a': 'Sien elke deur', 'hero.h1b': 'wat reeds vir jou oop is.',
    'hero.lead': "Vul jou besonderhede een keer in. Match Made toets elke werk, leerlingskap en beurs teen jou profiel, sê vir jou hoekom, en laat nooit 'n bedrieër naby jou nie.",
    'hero.cta1': 'Kry jou passings, dis gratis', 'hero.cta2': 'Sien Thandi se passings',
    'approach.eyebrow': 'Ons benadering',
    'approach.text': 'Werk soek behoort nie soos klop aan toe deure te voel nie. Ons lees die reëls vir jou, wys presies wat kort, en hou die bedrieërs weg.',
    'how.h': 'Een profiel. Elke reël, vir jou nagegaan.',
    'how.p': "Advertensies steek hul reëls weg in lang PDF's. Ons haal dit uit, toets dit teen jou profiel, en wys jou die rede vir elke ja en elke nee.",
    'how.t1': 'Vul jou profiel een keer in, in sowat 3 minute', 'how.t2': 'Sien waarvoor jy kwalifiseer, en hoekom', 'how.t3': 'Vind die een kort kursus wat die meeste deure oopmaak',
    'how.btn': 'Bou my profiel',
    'feat.eyebrow': 'Wat jy kry', 'feat.h': 'Klein treetjies. Regte deure.',
    'feat.p': "Geen raaiwerk nie, geen data gemors op advertensies waarvoor jy nie kan aansoek doen nie. Net die geleenthede wat by jou pas, en 'n duidelike volgende stap vir dié wat amper pas.",
    'f1.h': 'Eerlike passings', 'f1.p': "Ja, nee of \"gaan dit na\" vir elke reël, nooit 'n vae telling nie.",
    'f2.h': 'Die beste volgende stap', 'f2.p': 'Ons rangskik kort kursusse volgens hoeveel deure hulle oopmaak, dan volgens koste.',
    'f3.h': 'Redes wat jy kan sien', 'f3.p': 'Elke besluit wys hoe dit bereik is, sodat jy dit kan vertrou of regmaak.',
    'bento.h': 'Veiliger soek begin met die hele prentjie.', 'bento.btn': 'Begin nou',
    'scam.h': 'Bedrogskild', 'scam.p': 'Advertensies wat geld vra, word gevang voordat hulle jou bereik.',
    'dead.h': 'Sluitingsdatums', 'dead.p': 'Herinneringe 7, 3 en 1 dag voor sluiting.',
    'docs.h': 'Dokumente', 'docs.p': "Ons laat weet jou wanneer 'n gesertifiseerde afskrif te oud is.",
    'path.h': "Jou pad na 'n doelwit", 'path.p': "Kies 'n doelwit soos wolkingenieur. Sien watter deure met elke stap oopgaan.",
    'faq.eyebrow': 'Goed om te weet', 'faq.h': 'Vrae voor jy begin?',
    'faq.items': [
      ['Vir wie is Match Made?', "Vir jong Suid-Afrikaners wat werk, leerlingskappe, beurse, internskappe, hackathons en befondsing soek. Dit is gebou om op 'n goedkoop foon met min data te werk."],
      ['Hoe besluit julle waarvoor ek kwalifiseer?', 'Elke advertensie word in duidelike reëls omgesit: studieveld, NKR-vlak, gemiddeld, ouderdom, ligging, ondervinding. Ons toets jou profiel teen elke reël en wys jou ja, nee of "gaan dit na", met die rede.'],
      ['Kos dit iets?', "Nee. Match Made is gratis vir jongmense. Enige advertensie wat vra dat jy 'n fooi betaal om aansoek te doen, word gemerk en geblokkeer voordat dit jou bereik."],
      ['Wat gebeur met my persoonlike inligting?', 'Ons volg POPIA. Ons stoor nooit jou ID-nommer nie, ons deel net met vennote as jy ja sê, en jy kan jou rekening enige tyd uitvee.'],
      ['Doen Match Made namens my aansoek?', 'Nee. Ons wys jou wat oop is, wat kort en wanneer dit sluit. Jy doen aansoek op die amptelike webwerf, sodat jy in beheer bly.'],
    ],
    'cta.eyebrow': 'Jou volgende stap begin hier', 'cta.h1': 'Jy hoef nie vandag', 'cta.h2': 'vir alles aansoek te doen nie.',
    'cta.p': 'Net vir dié wat vir jou oop is.', 'cta.have': "Het jy reeds 'n rekening?",
    'demo.title': 'Probeer die demo', 'demo.thandi': 'Gaan voort as Thandi', 'demo.recruiter': 'Werwersportaal', 'demo.admin': 'Admin-hersieningsry', 'demo.reset': 'Stel demodata terug',
    'demo.noteDemo': 'Demomodus: fiktiewe organisasies gegrond op regte Suid-Afrikaanse advertensies.',
    'demo.noteLive': 'Gekoppel aan die Match Made-API: regte passings, regte databasis.',
    'ft.explore': 'Verken', 'ft.partners': 'Vir vennote', 'ft.post': "Plaas 'n geleentheid", 'ft.verify': 'Verifieer advertensies',
    'ft.data': 'Jou data', 'ft.popia': 'POPIA-nakomend', 'ft.noid': 'Geen ID-nommers gestoor nie', 'ft.built': 'Gebou by',
    'ft.small': 'Match Made doen nooit namens jou aansoek nie en vra nooit geld van jongmense nie.',
    'auth.signup': ['Stap 1 van 3', 'Jou deure begin hier.', 'Een profiel, getoets teen elke advertensie. Gratis, en dit neem sowat 3 minute.'],
    'auth.login': ['Welkom terug', 'Jou passings wag.', 'Gaan voort waar jy opgehou het: nuwe passings, sluitingsdatums en herinneringe.'],
    'auth.consent': ['Stap 2 van 3', 'Jou data bly joune.', 'Ons volg POPIA. Geen ID-nommers nie, niks word gedeel sonder jou ja nie, vee enige tyd uit.'],
    'auth.profile': ['Stap 3 van 3', 'Sê dit een keer. Ons toets die res.', 'Elke veld hier word slegs gebruik om die reëls in advertensies te toets. Niks anders nie.'],
    'auth.edit': ['Jou profiel', 'Hou dit op datum, hou dit eerlik.', 'Verander enigiets hier en jou passings word dadelik bygewerk.'],
    'auth.small': 'Match Made doen nooit namens jou aansoek nie en vra nooit geld van jongmense nie.',
    'home.hello': 'Hallo', 'home.saved': 'Jou gestoorde lys',
    'home.qualify1': 'Jy kwalifiseer vir 1 geleentheid', 'home.qualifyN': 'Jy kwalifiseer vir {n} geleenthede', 'home.oneAway': '{n} een reël weg',
    'set.profile': 'My profiel', 'set.edit': 'Wysig', 'set.reminders': 'Sluitingsdatum-herinneringe', 'set.data': 'Jou data (POPIA)', 'set.language': 'Taal',
    'set.languageNote': 'Sommige skerms is nog in Engels terwyl ons die vertalings klaarmaak.',
    'lang.label': 'Taal',
  },
};

export function t(key, vars) {
  let v = D[lang]?.[key] ?? D.en[key] ?? key;
  if (vars && typeof v === 'string') v = v.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  return v;
}
export function useT() {
  useSyncExternalStore(subscribe, () => lang);
  return t;
}
export function useLang() { return useSyncExternalStore(subscribe, () => lang); }

export function LanguagePicker({ className = '', dark = false }) {
  const cur = useLang();
  return (
    <label className={`lang-pick ${dark ? 'dark' : ''} ${className}`}>
      <span aria-hidden="true">🌐</span>
      <span className="sr-only">{t('lang.label')}</span>
      <select value={cur} onChange={(e) => setLang(e.target.value)} aria-label={t('lang.label')}>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
    </label>
  );
}
