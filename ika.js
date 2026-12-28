(() => {
  const translations = {
    eu: {
      invite: "Izan zaitez gure komunitateko kide",
      motto: "Nortasun desberdinak. Bide bera",
      rep: "SKBC GIPUZKOA da IKAren ordezkari ofiziala Espainian.",
      caption: "IKAren nazioarteko mintegia · Dingle, Irlanda · 2026",
      community: "IKA komunitatea",
      about: "International Kempo Association (IKA) elkarteak hainbat herrialdetako klubak biltzen ditu elkarrekin entrenatzeko, mintegietan ezagutzak partekatzeko eta lehiaketetan parte hartzeko.",
      annual: "Urtero nazioarteko topaketa egiten dugu, urtez urte herrialdez aldatuta. IKAn erabakiak hartzeko, herrialde bakoitzak ordezkari bat eta boto bat ditu.",
      dojo: "Espainiako dojo baten arduraduna zara?",
      first: "Irakaslea edo dojo bateko arduraduna bazara, kontaiguzu non entrenatzen duzuen eta zer partekatu nahi duzuen. Jarduera batean lagundu dezakezue edo IKAko kide izateko aukera aztertu.",
      next: "WhatsApp bidezko elkarrizketa pribatu batean argituko ditugu zure zalantzak eta hurrengo urratsak azalduko dizkizugu. Lehen harreman horrek ez dakar inolako konpromisorik.",
      chat: "Hitz egin dezagun konpromisorik gabe",
      album: "Ikusi IKAren Irlandako argazki bilduma · 2026",
      questions: "Ohiko galderak",
      q1: "Nork antolatzen du gure kluba?",
      a1: "Klubak bere autonomiari eusten dio eta bere barne antolaketa erabakitzen du.",
      q2: "Gure nortasunari eutsiko diogu?",
      a2: "Bai. Dojo bakoitzak bere izena, ikurra eta nortasuna gordetzen ditu.",
      q3: "Zer jardueratan parte har dezakegu?",
      a3: "Entrenamenduak, mintegiak, lehiaketak eta urteroko nazioarteko topaketa daude. Beste erakunde batzuekin elkarlanean jarrai dezakezue, ekitaldi bakoitzaren baldintzak betez.",
      q4: "Zer ziurtagiri eskaintzen ditu IKAk?",
      a4: "IKAk azterketa ziurtatuak, diplomak eta garaikurrak eskaintzen ditu. IKAko kide egitean zure graduari eutsi nahi badiozu, galdetu ea zure diziplina bateragarria den eta nola egiazta dezakezun zure gradua.",
      q5: "Nola eska dezakegu IKAko kide izatea?",
      a5: "Idatzi SKBC GIPUZKOAri WhatsApp bidez. Lehen elkarrizketaren ondoren aurrera egin nahi baduzue, eskaera aurkezten lagunduko dizuegu."
    },
    en: {
      invite: "Become part of our community",
      motto: "Different identities. A shared path",
      rep: "SKBC GIPUZKOA is the official IKA representative in Spain.",
      caption: "IKA international seminar · Dingle, Ireland · 2026",
      community: "The IKA community",
      about: "The International Kempo Association (IKA) brings clubs from different countries together to train, exchange knowledge at seminars and take part in competitions.",
      annual: "We hold an international gathering in a different country each year. Each country has one representative and one vote in IKA decisions.",
      dojo: "Do you run a dojo in Spain?",
      first: "If you teach or manage a dojo, tell us where you train and what you would like to share. You can collaborate on an event or explore joining IKA.",
      next: "We’ll answer your questions and explain the next steps in a private WhatsApp conversation. There’s no obligation to join.",
      chat: "Let’s talk, with no obligation",
      album: "View the IKA Ireland photo album · 2026",
      questions: "Frequently asked questions",
      q1: "Who runs our club?",
      a1: "Your club remains autonomous and decides how to organise its internal affairs.",
      q2: "Do we keep our identity?",
      a2: "Yes. Each dojo keeps its name, emblem and identity.",
      q3: "What activities can we join?",
      a3: "Activities include training sessions, seminars, competitions and an annual international gathering. You can continue working with other organisations while respecting the conditions of each event.",
      q4: "What certifications does IKA offer?",
      a4: "IKA offers certified examinations, diplomas and trophies. If you want to keep your grade when you join IKA, contact us to check whether your discipline is compatible and how to provide proof of your grade.",
      q5: "How do we apply to join?",
      a5: "Contact SKBC GIPUZKOA on WhatsApp. If you decide to proceed after our first conversation, we’ll guide you through the application."
    }
  };
  const requested = new URLSearchParams(location.search).get("lang");
  const lang = ["eu", "en"].includes(requested) ? requested : "es";
  const { settings, languages } = window.SKBC_CONTENT;
  const ika = languages[lang].ika;
  const byId = id => document.getElementById(id);
  document.documentElement.lang = lang;
  document.querySelector(`nav [lang="${lang}"]`).setAttribute("aria-current", "page");
  for (const [id, text] of Object.entries(translations[lang] || {})) {
    byId(id).textContent = text;
  }
  const descriptions = {
    eu: ["Parte-hartzaileak binaka entrenatzen Dinglen", "Parte-hartzaileak mintegiko atsedenaldian"],
    en: ["Participants training in pairs in Dingle", "Participants during a seminar break"]
  };
  if (descriptions[lang]) {
    document.querySelectorAll("figure img").forEach((img, i) => img.alt = descriptions[lang][i]);
  }
  byId("country").textContent = ika.badge;
  byId("official").textContent = ika.button;
  byId("official").href = settings.ikaUrl;
  byId("chat").href = `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(ika.badge)}`;
  const query = lang === "es" ? "" : "?lang=" + lang;
  byId("home").href = "./" + query;
  document.title = ika.badge + " | " + byId("invite").textContent;
  document.querySelector('meta[name="description"]').content = byId("rep").textContent + " " + byId("about").textContent;
  document.querySelector('link[rel="canonical"]').href += query;
})();
