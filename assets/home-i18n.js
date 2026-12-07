(()=>{
  'use strict';

  const messages={
    en:{
      'meta.title':'MONSI AI | Smart tools for everyday life','meta.desc':'MONSI AI builds practical apps for everyday life. Explore LifeDashPro, BalkanVibes Lite, MK Ponudi, Moja Pcelka and more.',
      'nav.apps':'Apps','nav.studio':'Studio','nav.support':'Support','nav.privacy':'Privacy','nav.web':'LifeDashPro Web','lang.label':'Language',
      'hero.eyebrow':'MONSI AI app ecosystem','hero.title1':'Useful apps.','hero.title2':'One growing ecosystem.','hero.lead':'Practical tools for organization, mobility, local offers, home services and Balkan radio — designed as focused products with a shared MONSI AI identity.','hero.open':'Open LifeDashPro Web','hero.explore':'Explore the apps','hero.meta1':'Android + Web','hero.meta2':'Real product screens',
      'stage.current':'Current development line','stage.fresh':'Fresh screens from the apps we are building now.',
      'strip.life':'Personal dashboard + web workspace','strip.radio':'Fast Balkan radio experience','strip.offers':'Local offers across Macedonia','strip.bee':'Home services on one screen',
      'apps.kicker':'Featured apps','apps.title':'Four products. Four clear jobs.','apps.lead':'Each app is focused enough to be useful on its own, while MONSI AI gives the products a consistent home for support, trust information and future connections.',
      'life.badge':'Flagship · Android + Web','life.tag':'Your life. One dashboard.','life.desc':'Notes, finance, documents, family, vehicles, route planning, live information and radio — organized around one personal workspace.','life.open':'Open Web app',
      'radio.badge':'Lite · Android','radio.tag':'Balkan radio, simplified.','radio.desc':'A lightweight radio experience with quick station access, country browsing, favorites and a clear driving-friendly mode.','radio.open':'Explore BalkanVibes',
      'offers.badge':'In development','offers.tag':'Discover what is available today.','offers.desc':'Hotels, restaurants, SPA, pools, shops and daily offers brought into one Macedonia-focused discovery experience.','offers.status':'Current connected development build',
      'bee.badge':'Early build','bee.tag':'Home services, one tap away.','bee.desc':'A service marketplace concept for finding and organizing practical home services through a simple account-based mobile experience.','bee.status':'Active development',
      'studio.kicker':'MONSI AI Studio','studio.title':'Different apps, one recognizable product family.','studio.lead':'We keep each product focused, then reuse the things that should feel consistent: clean navigation, clear states, account safety, useful data and support under one public MONSI AI home.','studio.support':'Support center','studio.privacy':'Privacy','studio.i1':'Real screens first','studio.d1':'Public previews are based on the current app direction instead of generic stock mockups.','studio.i2':'Focused experiences','studio.d2':'Radio stays fast, offers stay discoverable, services stay simple and LifeDashPro remains the larger personal hub.','studio.i3':'One trust layer','studio.d3':'Support, privacy, terms and account deletion stay easy to reach from mkdigital.app.',
      'more.kicker':'More from the studio','more.title':'Focused tools can stand on their own too.','more.lead':'Smaller products can stay independent while useful ideas also feed the wider MONSI AI ecosystem.','more.badge':'Productivity','more.desc':'A dedicated notes workspace for reminders, attachments, reusable contacts and organized personal records.','more.open':'View Notes Pro',
      'trust.kicker':'Support & trust','trust.title':'Everything important stays easy to find.','trust.p':'How MONSI AI apps handle data.','trust.t':'Service rules and product information.','trust.s':'Contact and troubleshooting help.','trust.d':'LifeDashPro account deletion information.','footer.tag':'Smart tools for everyday life'
    },
    mk:{
      'meta.title':'MONSI AI | Паметни алатки за секојдневието','meta.desc':'MONSI AI создава практични апликации за секојдневието. Истражи ги LifeDashPro, BalkanVibes Lite, MK Ponudi, Moja Pcelka и други.',
      'nav.apps':'Апликации','nav.studio':'Студио','nav.support':'Поддршка','nav.privacy':'Приватност','nav.web':'LifeDashPro Web','lang.label':'Јазик',
      'hero.eyebrow':'MONSI AI екосистем на апликации','hero.title1':'Корисни апликации.','hero.title2':'Еден екосистем што расте.','hero.lead':'Практични алатки за организација, мобилност, локални понуди, домашни услуги и балканско радио — како фокусирани производи со заеднички MONSI AI идентитет.','hero.open':'Отвори LifeDashPro Web','hero.explore':'Разгледај ги апликациите','hero.meta1':'Android + Web','hero.meta2':'Вистински екрани од производите',
      'stage.current':'Тековна развојна линија','stage.fresh':'Нови екрани од апликациите што ги развиваме сега.',
      'strip.life':'Личен dashboard + web работен простор','strip.radio':'Брзо балканско радио','strip.offers':'Локални понуди низ Македонија','strip.bee':'Домашни услуги на еден екран',
      'apps.kicker':'Главни апликации','apps.title':'Четири производи. Четири јасни намени.','apps.lead':'Секоја апликација е доволно фокусирана да биде корисна сама по себе, а MONSI AI им дава заеднички дом за поддршка, доверба и идни поврзувања.',
      'life.badge':'Главна · Android + Web','life.tag':'Твојот живот. Еден dashboard.','life.desc':'Белешки, финансии, документи, семејство, возила, планирање рути, live информации и радио — организирани во еден личен работен простор.','life.open':'Отвори Web апликација',
      'radio.badge':'Lite · Android','radio.tag':'Балканско радио, поедноставено.','radio.desc':'Лесно радио искуство со брз пристап до станици, пребарување по држави, омилени и јасен режим за возење.','radio.open':'Отвори BalkanVibes',
      'offers.badge':'Во развој','offers.tag':'Откриј што е достапно денес.','offers.desc':'Хотели, ресторани, SPA, базени, продавници и дневни понуди во едно искуство фокусирано на Македонија.','offers.status':'Тековен поврзан развоен build',
      'bee.badge':'Рана верзија','bee.tag':'Домашни услуги со еден допир.','bee.desc':'Концепт за marketplace за наоѓање и организирање практични домашни услуги преку едноставна мобилна апликација со кориснички профили.','bee.status':'Активен развој',
      'studio.kicker':'MONSI AI Студио','studio.title':'Различни апликации, едно препознатливо семејство.','studio.lead':'Секој производ останува фокусиран, а заедничките работи ги усогласуваме: чиста навигација, јасни состојби, безбедни профили, корисни податоци и поддршка под еден MONSI AI дом.','studio.support':'Центар за поддршка','studio.privacy':'Приватност','studio.i1':'Вистински екрани прво','studio.d1':'Јавните прегледи се базираат на тековната насока на апликациите, а не на генерички stock mockups.','studio.i2':'Фокусирани искуства','studio.d2':'Радиото останува брзо, понудите лесни за откривање, услугите едноставни, а LifeDashPro е поголемиот личен hub.','studio.i3':'Еден слој на доверба','studio.d3':'Поддршка, приватност, услови и бришење профил се лесно достапни преку mkdigital.app.',
      'more.kicker':'Повеќе од студиото','more.title':'Фокусираните алатки можат да бидат самостојни.','more.lead':'Помалите производи можат да останат независни, а корисните идеи да се вклучуваат и во поширокиот MONSI AI екосистем.','more.badge':'Продуктивност','more.desc':'Посебен простор за белешки, потсетници, прилози, контакти и организирани лични записи.','more.open':'Отвори Белешки Pro',
      'trust.kicker':'Поддршка и доверба','trust.title':'Сè важно е лесно достапно.','trust.p':'Како MONSI AI апликациите ги обработуваат податоците.','trust.t':'Правила за користење и информации за производите.','trust.s':'Контакт и помош при проблеми.','trust.d':'Информации за бришење LifeDashPro профил.','footer.tag':'Паметни алатки за секојдневието'
    },
    de:{
      'meta.title':'MONSI AI | Smarte Tools für den Alltag','meta.desc':'MONSI AI entwickelt praktische Apps für den Alltag. Entdecke LifeDashPro, BalkanVibes Lite, MK Ponudi, Moja Pcelka und mehr.',
      'nav.apps':'Apps','nav.studio':'Studio','nav.support':'Support','nav.privacy':'Datenschutz','nav.web':'LifeDashPro Web','lang.label':'Sprache',
      'hero.eyebrow':'MONSI AI App-Ökosystem','hero.title1':'Nützliche Apps.','hero.title2':'Ein wachsendes Ökosystem.','hero.lead':'Praktische Tools für Organisation, Mobilität, lokale Angebote, Haushaltsservices und Balkan-Radio — als fokussierte Produkte mit einer gemeinsamen MONSI AI Identität.','hero.open':'LifeDashPro Web öffnen','hero.explore':'Apps entdecken','hero.meta1':'Android + Web','hero.meta2':'Echte Produktansichten',
      'stage.current':'Aktuelle Entwicklungslinie','stage.fresh':'Aktuelle Screens aus den Apps, an denen wir gerade arbeiten.',
      'strip.life':'Persönliches Dashboard + Web-Arbeitsbereich','strip.radio':'Schnelles Balkan-Radio','strip.offers':'Lokale Angebote in Nordmazedonien','strip.bee':'Haushaltsservices auf einem Bildschirm',
      'apps.kicker':'Ausgewählte Apps','apps.title':'Vier Produkte. Vier klare Aufgaben.','apps.lead':'Jede App ist eigenständig fokussiert, während MONSI AI eine gemeinsame Basis für Support, Vertrauen und zukünftige Verbindungen bietet.',
      'life.badge':'Flaggschiff · Android + Web','life.tag':'Dein Leben. Ein Dashboard.','life.desc':'Notizen, Finanzen, Dokumente, Familie, Fahrzeuge, Routenplanung, Live-Informationen und Radio — organisiert in einem persönlichen Arbeitsbereich.','life.open':'Web-App öffnen',
      'radio.badge':'Lite · Android','radio.tag':'Balkan-Radio, einfach gemacht.','radio.desc':'Eine leichte Radio-App mit schnellem Senderzugriff, Ländernavigation, Favoriten und einem klaren fahrfreundlichen Modus.','radio.open':'BalkanVibes öffnen',
      'offers.badge':'In Entwicklung','offers.tag':'Entdecke, was heute verfügbar ist.','offers.desc':'Hotels, Restaurants, SPA, Pools, Geschäfte und Tagesangebote in einer auf Nordmazedonien fokussierten Entdeckungs-App.','offers.status':'Aktueller verbundener Entwicklungs-Build',
      'bee.badge':'Frühe Version','bee.tag':'Haushaltsservices mit einem Fingertipp.','bee.desc':'Ein Marketplace-Konzept zum Finden und Organisieren praktischer Haushaltsservices über eine einfache mobile App mit Benutzerkonten.','bee.status':'Aktive Entwicklung',
      'studio.kicker':'MONSI AI Studio','studio.title':'Verschiedene Apps, eine erkennbare Produktfamilie.','studio.lead':'Jedes Produkt bleibt fokussiert. Gemeinsam bleiben Navigation, klare Zustände, Kontosicherheit, nützliche Daten und Support unter einem öffentlichen MONSI AI Zuhause.','studio.support':'Support-Center','studio.privacy':'Datenschutz','studio.i1':'Echte Screens zuerst','studio.d1':'Öffentliche Vorschauen basieren auf dem aktuellen Produktstand statt auf generischen Stock-Mockups.','studio.i2':'Fokussierte Erlebnisse','studio.d2':'Radio bleibt schnell, Angebote auffindbar, Services einfach und LifeDashPro der größere persönliche Hub.','studio.i3':'Eine Vertrauensebene','studio.d3':'Support, Datenschutz, Bedingungen und Kontolöschung bleiben über mkdigital.app leicht erreichbar.',
      'more.kicker':'Mehr aus dem Studio','more.title':'Fokussierte Tools können auch eigenständig sein.','more.lead':'Kleinere Produkte können unabhängig bleiben, während gute Ideen auch in das größere MONSI AI Ökosystem einfließen.','more.badge':'Produktivität','more.desc':'Ein eigener Notizbereich für Erinnerungen, Anhänge, Kontakte und organisierte persönliche Einträge.','more.open':'Notizen Pro öffnen',
      'trust.kicker':'Support & Vertrauen','trust.title':'Alles Wichtige bleibt leicht auffindbar.','trust.p':'Wie MONSI AI Apps mit Daten umgehen.','trust.t':'Nutzungsregeln und Produktinformationen.','trust.s':'Kontakt und Hilfe bei Problemen.','trust.d':'Informationen zur Löschung eines LifeDashPro Kontos.','footer.tag':'Smarte Tools für den Alltag'
    },
    sr:{
      'nav.apps':'Aplikacije','nav.studio':'Studio','nav.support':'Podrška','nav.privacy':'Privatnost','nav.web':'LifeDashPro Web','lang.label':'Jezik','hero.eyebrow':'MONSI AI ekosistem aplikacija','hero.title1':'Korisne aplikacije.','hero.title2':'Jedan ekosistem koji raste.','hero.lead':'Praktični alati za organizaciju, mobilnost, lokalne ponude, kućne usluge i balkanski radio — kao fokusirani proizvodi sa zajedničkim MONSI AI identitetom.','hero.open':'Otvori LifeDashPro Web','hero.explore':'Pogledaj aplikacije','hero.meta1':'Android + Web','hero.meta2':'Pravi ekrani proizvoda','stage.current':'Aktuelna razvojna linija','stage.fresh':'Sveži ekrani iz aplikacija koje trenutno razvijamo.','apps.kicker':'Istaknute aplikacije','apps.title':'Četiri proizvoda. Četiri jasna zadatka.','apps.lead':'Svaka aplikacija ima jasan fokus, dok MONSI AI pruža zajednički dom za podršku, poverenje i buduća povezivanja.','life.tag':'Tvoj život. Jedan dashboard.','life.desc':'Beleške, finansije, dokumenti, porodica, vozila, planiranje ruta, live informacije i radio — organizovani u jednom ličnom radnom prostoru.','life.open':'Otvori Web aplikaciju','radio.tag':'Balkanski radio, jednostavnije.','radio.desc':'Lagan radio sa brzim pristupom stanicama, pregledom po državama, favoritima i jasnim režimom za vožnju.','radio.open':'Otvori BalkanVibes','offers.badge':'U razvoju','offers.tag':'Otkrij šta je dostupno danas.','offers.status':'Aktuelni povezani razvojni build','bee.badge':'Rana verzija','bee.tag':'Kućne usluge jednim dodirom.','bee.status':'Aktivan razvoj','studio.kicker':'MONSI AI Studio','studio.title':'Različite aplikacije, jedna prepoznatljiva porodica proizvoda.','studio.support':'Centar za podršku','studio.privacy':'Privatnost','trust.kicker':'Podrška i poverenje','trust.title':'Sve važno je lako pronaći.','footer.tag':'Pametni alati za svakodnevni život'
    },
    hr:{
      'nav.apps':'Aplikacije','nav.studio':'Studio','nav.support':'Podrška','nav.privacy':'Privatnost','nav.web':'LifeDashPro Web','lang.label':'Jezik','hero.eyebrow':'MONSI AI ekosustav aplikacija','hero.title1':'Korisne aplikacije.','hero.title2':'Jedan ekosustav koji raste.','hero.lead':'Praktični alati za organizaciju, mobilnost, lokalne ponude, kućne usluge i balkanski radio — kao fokusirani proizvodi sa zajedničkim MONSI AI identitetom.','hero.open':'Otvori LifeDashPro Web','hero.explore':'Istraži aplikacije','hero.meta1':'Android + Web','hero.meta2':'Stvarni zasloni proizvoda','stage.current':'Aktualna razvojna linija','stage.fresh':'Svježi zasloni iz aplikacija koje trenutačno razvijamo.','apps.kicker':'Istaknute aplikacije','apps.title':'Četiri proizvoda. Četiri jasne namjene.','apps.lead':'Svaka aplikacija ima jasan fokus, dok MONSI AI pruža zajednički dom za podršku, povjerenje i buduća povezivanja.','life.tag':'Tvoj život. Jedan dashboard.','life.desc':'Bilješke, financije, dokumenti, obitelj, vozila, planiranje ruta, live informacije i radio — organizirani u jednom osobnom radnom prostoru.','life.open':'Otvori Web aplikaciju','radio.tag':'Balkanski radio, jednostavnije.','radio.desc':'Lagana radio aplikacija s brzim pristupom postajama, pregledom po državama, favoritima i jasnim načinom za vožnju.','radio.open':'Otvori BalkanVibes','offers.badge':'U razvoju','offers.tag':'Otkrij što je dostupno danas.','offers.status':'Aktualni povezani razvojni build','bee.badge':'Rana verzija','bee.tag':'Kućne usluge jednim dodirom.','bee.status':'Aktivan razvoj','studio.kicker':'MONSI AI Studio','studio.title':'Različite aplikacije, jedna prepoznatljiva obitelj proizvoda.','studio.support':'Centar za podršku','studio.privacy':'Privatnost','trust.kicker':'Podrška i povjerenje','trust.title':'Sve važno lako je pronaći.','footer.tag':'Pametni alati za svakodnevni život'
    },
    bs:{
      'nav.apps':'Aplikacije','nav.studio':'Studio','nav.support':'Podrška','nav.privacy':'Privatnost','nav.web':'LifeDashPro Web','lang.label':'Jezik','hero.eyebrow':'MONSI AI ekosistem aplikacija','hero.title1':'Korisne aplikacije.','hero.title2':'Jedan ekosistem koji raste.','hero.lead':'Praktični alati za organizaciju, mobilnost, lokalne ponude, kućne usluge i balkanski radio — kao fokusirani proizvodi sa zajedničkim MONSI AI identitetom.','hero.open':'Otvori LifeDashPro Web','hero.explore':'Istraži aplikacije','hero.meta1':'Android + Web','hero.meta2':'Stvarni ekrani proizvoda','stage.current':'Aktuelna razvojna linija','stage.fresh':'Novi ekrani iz aplikacija koje trenutno razvijamo.','apps.kicker':'Istaknute aplikacije','apps.title':'Četiri proizvoda. Četiri jasne namjene.','apps.lead':'Svaka aplikacija ima jasan fokus, dok MONSI AI pruža zajednički dom za podršku, povjerenje i buduća povezivanja.','life.tag':'Tvoj život. Jedan dashboard.','life.desc':'Bilješke, finansije, dokumenti, porodica, vozila, planiranje ruta, live informacije i radio — organizovani u jednom ličnom radnom prostoru.','life.open':'Otvori Web aplikaciju','radio.tag':'Balkanski radio, jednostavnije.','radio.desc':'Lagana radio aplikacija sa brzim pristupom stanicama, pregledom po državama, favoritima i jasnim režimom za vožnju.','radio.open':'Otvori BalkanVibes','offers.badge':'U razvoju','offers.tag':'Otkrij šta je dostupno danas.','offers.status':'Aktuelni povezani razvojni build','bee.badge':'Rana verzija','bee.tag':'Kućne usluge jednim dodirom.','bee.status':'Aktivan razvoj','studio.kicker':'MONSI AI Studio','studio.title':'Različite aplikacije, jedna prepoznatljiva porodica proizvoda.','studio.support':'Centar za podršku','studio.privacy':'Privatnost','trust.kicker':'Podrška i povjerenje','trust.title':'Sve važno je lako pronaći.','footer.tag':'Pametni alati za svakodnevni život'
    },
    bg:{
      'nav.apps':'Приложения','nav.studio':'Студио','nav.support':'Поддръжка','nav.privacy':'Поверителност','nav.web':'LifeDashPro Web','lang.label':'Език','hero.eyebrow':'MONSI AI екосистема от приложения','hero.title1':'Полезни приложения.','hero.title2':'Една растяща екосистема.','hero.lead':'Практични инструменти за организация, мобилност, местни оферти, домашни услуги и балканско радио — като фокусирани продукти с обща MONSI AI идентичност.','hero.open':'Отвори LifeDashPro Web','hero.explore':'Разгледай приложенията','hero.meta1':'Android + Web','hero.meta2':'Реални екрани от продуктите','stage.current':'Текуща развойна линия','stage.fresh':'Нови екрани от приложенията, които разработваме в момента.','apps.kicker':'Основни приложения','apps.title':'Четири продукта. Четири ясни цели.','apps.lead':'Всяко приложение има ясен фокус, а MONSI AI осигурява общ дом за поддръжка, доверие и бъдещи връзки.','life.tag':'Твоят живот. Един dashboard.','life.desc':'Бележки, финанси, документи, семейство, автомобили, маршрути, live информация и радио — организирани в едно лично пространство.','life.open':'Отвори Web приложението','radio.tag':'Балканско радио, по-лесно.','radio.desc':'Леко радио приложение с бърз достъп до станции, държави, любими и ясен режим за шофиране.','radio.open':'Отвори BalkanVibes','offers.badge':'В разработка','offers.tag':'Открий какво е налично днес.','offers.status':'Текущ свързан развоен build','bee.badge':'Ранна версия','bee.tag':'Домашни услуги с едно докосване.','bee.status':'Активна разработка','studio.kicker':'MONSI AI Студио','studio.title':'Различни приложения, едно разпознаваемо продуктово семейство.','studio.support':'Център за поддръжка','studio.privacy':'Поверителност','trust.kicker':'Поддръжка и доверие','trust.title':'Всичко важно се намира лесно.','footer.tag':'Умни инструменти за ежедневието'
    },
    sq:{
      'nav.apps':'Aplikacionet','nav.studio':'Studio','nav.support':'Mbështetje','nav.privacy':'Privatësia','nav.web':'LifeDashPro Web','lang.label':'Gjuha','hero.eyebrow':'Ekosistemi i aplikacioneve MONSI AI','hero.title1':'Aplikacione të dobishme.','hero.title2':'Një ekosistem që rritet.','hero.lead':'Mjete praktike për organizim, lëvizshmëri, oferta lokale, shërbime shtëpie dhe radio ballkanike — si produkte të fokusuara me një identitet të përbashkët MONSI AI.','hero.open':'Hap LifeDashPro Web','hero.explore':'Shiko aplikacionet','hero.meta1':'Android + Web','hero.meta2':'Pamje reale të produkteve','stage.current':'Linja aktuale e zhvillimit','stage.fresh':'Pamje të reja nga aplikacionet që po zhvillojmë tani.','apps.kicker':'Aplikacionet kryesore','apps.title':'Katër produkte. Katër qëllime të qarta.','apps.lead':'Çdo aplikacion ka fokus të qartë, ndërsa MONSI AI ofron një shtëpi të përbashkët për mbështetje, besim dhe lidhje të ardhshme.','life.tag':'Jeta jote. Një dashboard.','life.desc':'Shënime, financa, dokumente, familje, automjete, planifikim rruge, informacion live dhe radio — të organizuara në një hapësirë personale.','life.open':'Hap aplikacionin Web','radio.tag':'Radio ballkanike, më thjeshtë.','radio.desc':'Një radio e lehtë me qasje të shpejtë te stacionet, shtetet, të preferuarat dhe mënyrë të qartë për vozitje.','radio.open':'Hap BalkanVibes','offers.badge':'Në zhvillim','offers.tag':'Zbulo çfarë ka sot.','offers.status':'Build aktual i lidhur i zhvillimit','bee.badge':'Version i hershëm','bee.tag':'Shërbime shtëpie me një prekje.','bee.status':'Zhvillim aktiv','studio.kicker':'MONSI AI Studio','studio.title':'Aplikacione të ndryshme, një familje produktesh e dallueshme.','studio.support':'Qendra e mbështetjes','studio.privacy':'Privatësia','trust.kicker':'Mbështetje dhe besim','trust.title':'Gjithçka e rëndësishme gjendet lehtë.','footer.tag':'Mjete të zgjuara për jetën e përditshme'
    }
  };


  // Featured-app copy for DriveWave Player and five-product catalog.
  const featuredTranslations={
    "en": {
      "meta.desc": "Explore LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka and Notes Pro.",
      "apps.title": "Five featured apps. One home.",
      "apps.lead": "Explore our apps, with honest development status and official previews.",
      "strip.drive": "Radio, TV and local media on Android",
      "drive.badge": "Android · Preparing for release",
      "drive.tag": "Your media. One player.",
      "drive.desc": "Internet radio, TV streams, road cameras, YouTube playback and music or video from your device or USB storage. Designed for Android phones and compatible in-car screens.",
      "drive.open": "Discover DriveWave Player",
      "drive.status": "Release preparation · not yet available on Google Play",
      "drive.preview": "Official app artwork"
    },
    "mk": {
      "meta.desc": "LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka и Белешки Pro.",
      "apps.title": "Пет истакнати апликации. Еден дом.",
      "apps.lead": "Откриј ги нашите апликации, со јасен статус на развој и оригинални визуелни материјали.",
      "strip.drive": "Радио, ТВ и локални медиуми на Android",
      "drive.badge": "Android · Подготовка за објавување",
      "drive.tag": "Твоите медиуми. Еден плеер.",
      "drive.desc": "Интернет радио, ТВ стримови, патни камери, YouTube и музика или видео од телефонот или USB. Наменет за Android телефони и компатибилни екрани во автомобил.",
      "drive.open": "Погледни DriveWave Player",
      "drive.status": "Во подготовка · сè уште не е достапна на Google Play",
      "drive.preview": "Оригинален дизајн на апликацијата"
    },
    "de": {
      "meta.desc": "Entdecke LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka und Notes Pro.",
      "apps.title": "Fünf vorgestellte Apps. Ein Zuhause.",
      "apps.lead": "Entdecke unsere Apps mit transparentem Entwicklungsstand und offiziellen Produktbildern.",
      "strip.drive": "Radio, TV und lokale Medien auf Android",
      "drive.badge": "Android · In Vorbereitung",
      "drive.tag": "Deine Medien. Ein Player.",
      "drive.desc": "Internetradio, TV-Streams, Verkehrskameras, YouTube und Musik oder Videos vom Gerät oder USB. Für Android-Smartphones und kompatible Displays im Auto.",
      "drive.open": "DriveWave Player entdecken",
      "drive.status": "Veröffentlichung in Vorbereitung · noch nicht bei Google Play",
      "drive.preview": "Offizielles App-Motiv"
    },
    "sr": {
      "meta.desc": "LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka i Beleške Pro.",
      "apps.title": "Pet istaknutih aplikacija. Jedno mesto.",
      "apps.lead": "Pogledajte aplikacije, status razvoja i originalne vizuale.",
      "strip.drive": "Radio, TV i lokalni mediji na Androidu",
      "drive.badge": "Android · Priprema za objavu",
      "drive.tag": "Tvoji mediji. Jedan plejer.",
      "drive.desc": "Internet radio, TV strimovi, kamere na putevima, YouTube i muzika ili video sa uređaja ili USB-a. Za Android telefone i kompatibilne ekrane u vozilu.",
      "drive.open": "Pogledaj DriveWave Player",
      "drive.status": "U pripremi · još nije dostupan na Google Play-u",
      "drive.preview": "Zvanični vizuelni materijal aplikacije"
    },
    "hr": {
      "meta.desc": "LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka i Bilješke Pro.",
      "apps.title": "Pet istaknutih aplikacija. Jedno mjesto.",
      "apps.lead": "Istražite aplikacije, njihov razvojni status i izvorne vizuale.",
      "strip.drive": "Radio, TV i lokalni mediji na Androidu",
      "drive.badge": "Android · Priprema za objavu",
      "drive.tag": "Tvoji mediji. Jedan player.",
      "drive.desc": "Internetski radio, TV streamovi, prometne kamere, YouTube te glazba ili video s uređaja ili USB-a. Za Android telefone i kompatibilne zaslone u autu.",
      "drive.open": "Otkrij DriveWave Player",
      "drive.status": "U pripremi · još nije dostupan na Google Playu",
      "drive.preview": "Službeni vizual aplikacije"
    },
    "bs": {
      "meta.desc": "LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka i Bilješke Pro.",
      "apps.title": "Pet istaknutih aplikacija. Jedno mjesto.",
      "apps.lead": "Pogledajte aplikacije, stanje razvoja i originalne vizuale.",
      "strip.drive": "Radio, TV i lokalni mediji na Androidu",
      "drive.badge": "Android · Priprema za objavu",
      "drive.tag": "Tvoji mediji. Jedan plejer.",
      "drive.desc": "Internet radio, TV streamovi, kamere na putevima, YouTube i muzika ili video s uređaja ili USB-a. Za Android telefone i kompatibilne ekrane u vozilu.",
      "drive.open": "Pogledaj DriveWave Player",
      "drive.status": "U pripremi · još nije dostupan na Google Playu",
      "drive.preview": "Zvanični vizual aplikacije"
    },
    "bg": {
      "meta.desc": "LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka и Notes Pro.",
      "apps.title": "Пет избрани приложения. Един дом.",
      "apps.lead": "Разгледайте приложенията, етапите на разработка и оригиналните изображения.",
      "strip.drive": "Радио, ТВ и локални медии на Android",
      "drive.badge": "Android · Подготовка за публикуване",
      "drive.tag": "Твоите медии. Един плеър.",
      "drive.desc": "Интернет радио, ТВ потоци, пътни камери, YouTube, музика и видео от телефона или USB. За Android телефони и съвместими автомобилни екрани.",
      "drive.open": "Разгледай DriveWave Player",
      "drive.status": "В подготовка · все още не е в Google Play",
      "drive.preview": "Официална визия на приложението"
    },
    "sq": {
      "meta.desc": "LifeDashPro, DriveWave Player, BalkanVibes Lite, MK Ponudi, Moja Pcelka dhe Notes Pro.",
      "apps.title": "Pesë aplikacione të veçuara. Një vend.",
      "apps.lead": "Shikoni aplikacionet, statusin e zhvillimit dhe pamjet origjinale.",
      "strip.drive": "Radio, TV dhe media lokale në Android",
      "drive.badge": "Android · Në përgatitje për publikim",
      "drive.tag": "Mediat e tua. Një player.",
      "drive.desc": "Radio në internet, transmetime TV, kamera rrugore, YouTube dhe muzikë ose video nga pajisja ose USB. Për telefona Android dhe ekrane të përshtatshme në makinë.",
      "drive.open": "Zbulo DriveWave Player",
      "drive.status": "Në përgatitje · ende jo në Google Play",
      "drive.preview": "Pamja zyrtare e aplikacionit"
    }
  };
  for(const language of Object.keys(featuredTranslations)) Object.assign(messages[language],featuredTranslations[language]);

  const studioCopy={
  "en": {
    "new.skip": "Skip to content",
    "new.studio": "Independent app studio",
    "new.hero1": "Make room for",
    "new.hero2": "everyday life.",
    "new.lead": "Plan the day, take the next trip, or put on your favorite station. Find the Android and web apps built for it.",
    "new.available": "Available now",
    "new.studioTitle": "More from the studio",
    "new.studioLead": "Explore product previews and apps that are still in development.",
    "new.privacy": "Privacy Policy",
    "new.terms": "Terms of Use",
    "new.delete": "Delete Account"
  },
  "mk": {
    "new.skip": "Прескокни до содржината",
    "new.studio": "Независно студио за апликации",
    "new.hero1": "Направи место за",
    "new.hero2": "секојдневието.",
    "new.lead": "Планирај го денот, подготви го следното патување или пушти ја омилената станица. Откриј ги нашите апликации за Android и веб.",
    "new.available": "Достапни сега",
    "new.studioTitle": "Уште од студиото",
    "new.studioLead": "Разгледај ги проектите и апликациите што се во развој.",
    "new.privacy": "Политика за приватност",
    "new.terms": "Услови за користење",
    "new.delete": "Избриши сметка"
  },
  "de": {
    "new.skip": "Zum Inhalt springen",
    "new.studio": "Unabhängiges App-Studio",
    "new.hero1": "Mehr Platz für",
    "new.hero2": "den Alltag.",
    "new.lead": "Plane deinen Tag, bereite deine nächste Reise vor oder hör deinen Lieblingssender. Entdecke unsere Apps für Android und Web.",
    "new.available": "Jetzt verfügbar",
    "new.studioTitle": "Mehr aus dem Studio",
    "new.studioLead": "Entdecke Produktvorschauen und Apps, die noch in Entwicklung sind.",
    "new.privacy": "Datenschutzerklärung",
    "new.terms": "Nutzungsbedingungen",
    "new.delete": "Konto löschen"
  },
  "sr": {
    "new.skip": "Pređi na sadržaj",
    "new.studio": "Nezavisni studio za aplikacije",
    "new.hero1": "Napravi mesta za",
    "new.hero2": "svakodnevicu.",
    "new.lead": "Isplaniraj dan, spremi se za sledeće putovanje ili pusti omiljenu stanicu. Otkrij naše aplikacije za Android i veb.",
    "new.available": "Dostupno sada",
    "new.studioTitle": "Još iz studija",
    "new.studioLead": "Pogledaj najave i aplikacije koje su još u razvoju.",
    "new.privacy": "Politika privatnosti",
    "new.terms": "Uslovi korišćenja",
    "new.delete": "Izbriši nalog"
  },
  "hr": {
    "new.skip": "Prijeđi na sadržaj",
    "new.studio": "Neovisni studio za aplikacije",
    "new.hero1": "Napravi mjesta za",
    "new.hero2": "svakodnevicu.",
    "new.lead": "Isplaniraj dan, pripremi sljedeće putovanje ili pusti omiljenu postaju. Otkrij naše aplikacije za Android i web.",
    "new.available": "Dostupno sada",
    "new.studioTitle": "Još iz studija",
    "new.studioLead": "Pogledaj najave i aplikacije koje su još u razvoju.",
    "new.privacy": "Pravila privatnosti",
    "new.terms": "Uvjeti korištenja",
    "new.delete": "Izbriši račun"
  },
  "bs": {
    "new.skip": "Pređi na sadržaj",
    "new.studio": "Nezavisni studio za aplikacije",
    "new.hero1": "Napravi mjesta za",
    "new.hero2": "svakodnevicu.",
    "new.lead": "Isplaniraj dan, pripremi sljedeće putovanje ili pusti omiljenu stanicu. Otkrij naše aplikacije za Android i web.",
    "new.available": "Dostupno sada",
    "new.studioTitle": "Još iz studija",
    "new.studioLead": "Pogledaj najave i aplikacije koje su još u razvoju.",
    "new.privacy": "Politika privatnosti",
    "new.terms": "Uslovi korištenja",
    "new.delete": "Izbriši račun"
  },
  "bg": {
    "new.skip": "Към съдържанието",
    "new.studio": "Независимо студио за приложения",
    "new.hero1": "Направи място за",
    "new.hero2": "ежедневието.",
    "new.lead": "Планирай деня, подготви следващото пътуване или пусни любимата си станция. Открий нашите приложения за Android и уеб.",
    "new.available": "Налични сега",
    "new.studioTitle": "Още от студиото",
    "new.studioLead": "Разгледай проектите и приложенията, които още се разработват.",
    "new.privacy": "Политика за поверителност",
    "new.terms": "Условия за ползване",
    "new.delete": "Изтриване на акаунт"
  },
  "sq": {
    "new.skip": "Kalo te përmbajtja",
    "new.studio": "Studio e pavarur aplikacionesh",
    "new.hero1": "Bëj vend për",
    "new.hero2": "jetën e përditshme.",
    "new.lead": "Planifiko ditën, përgatit udhëtimin e radhës ose dëgjo stacionin tënd të preferuar. Zbulo aplikacionet tona për Android dhe web.",
    "new.available": "Të disponueshme tani",
    "new.studioTitle": "Më shumë nga studioja",
    "new.studioLead": "Shiko projektet dhe aplikacionet që janë ende në zhvillim.",
    "new.privacy": "Politika e privatësisë",
    "new.terms": "Kushtet e përdorimit",
    "new.delete": "Fshi llogarinë"
  }
};
  for(const [language,copy] of Object.entries(studioCopy)) Object.assign(messages[language],copy);

  const fallback=messages.en;
  const supported=Object.keys(messages);
  const select=document.querySelector('#languageSelect');
  const initial=(()=>{
    let saved=null;
    try{saved=localStorage.getItem('monsi_home_lang')}catch{}
    if(saved&&supported.includes(saved)) return saved;
    const browser=(navigator.language||'en').toLowerCase().split('-')[0];
    return supported.includes(browser)?browser:'en';
  })();

  function apply(lang){
    const dict=messages[lang]||fallback;
    document.documentElement.lang=lang;
    document.querySelectorAll('[data-i18n]').forEach(el=>{
      const key=el.dataset.i18n;
      const value=dict[key]??fallback[key];
      if(value!=null) el.textContent=value;
    });
    document.title=dict['meta.title']||fallback['meta.title'];
    const meta=document.querySelector('meta[name="description"]');
    if(meta) meta.setAttribute('content',dict['meta.desc']||fallback['meta.desc']);
    if(select){select.value=lang;select.setAttribute('aria-label',dict['lang.label']||fallback['lang.label']);}
    try{localStorage.setItem('monsi_home_lang',lang)}catch{}
  }

  if(select) select.addEventListener('change',e=>apply(e.target.value));
  apply(initial);
})();
