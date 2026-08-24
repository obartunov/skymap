/* Перенос наблюдателя по широте (LATITUDE-1A).

   Опыт делает ровно одно: ставит другую широту НАБЛЮДЕНИЯ, не трогая
   место человека. Поэтому и проверяется здесь не «повернулось ли небо
   красиво», а границы: что изменилось, что осталось прежним и один ли
   у широты хозяин.

   Астрономическая часть (крестик на карте Земли, полюса, экватор,
   неизменность геометрии тел) живёт в tests/latitude.mjs — там она
   считается числами, без разметки. */
import { els } from './lib/fake-dom.mjs';
import { P, К, fire, check, must } from './lib/harness.mjs';

check("latLab", "опыт открывается кнопкой и начинается с широты человека", () => {
  P.state.observer.latitudeDeg = 55.75;
  must(!P.state.latlab.active, "опыт открыт до нажатия");
  fire("latLab", "click");
  must(P.state.latlab.active, "кнопка не открыла опыт");
  must(els["latLab"].getAttribute("aria-pressed") === "true", "кнопка не отметилась нажатой");
  must(Math.abs(P.state.latlab.latitudeDeg - 55.75) < 1e-9,
       `опыт начался с ${P.state.latlab.latitudeDeg}, а человек стоит на 55.75`);
  must(els["latRail"].hidden === false, "полоса широты осталась скрытой");
  return `открыт на ${P.state.latlab.latitudeDeg}°`;
});

check("latSlide", "ползунок ведёт широту опыта, а не место человека", () => {
  const былаШирота = P.state.observer.latitudeDeg;
  const былаДолгота = P.state.observer.longitudeEastDeg;
  els["latSlide"].value = "-33.5";
  fire("latSlide", "input");
  must(Math.abs(P.state.latlab.latitudeDeg + 33.5) < 1e-9,
       `широта опыта ${P.state.latlab.latitudeDeg}, ждали −33.5`);
  must(P.state.observer.latitudeDeg === былаШирота,
       `место человека уехало на ${P.state.observer.latitudeDeg}`);
  must(P.state.observer.longitudeEastDeg === былаДолгота, "уехала долгота");
  /* и небо строится по ТОЙ ЖЕ широте, а не по прежней */
  P.rebuildFrame();
  const φ = К().observerFrame.latitudeDeg;
  must(Math.abs(φ + 33.5) < 1e-6, `кадр неба построен по широте ${φ}`);
  /* и подпись говорит про южное полушарие буквой, а не минусом */
  must(/33\.5°\s*ю/.test(els["latRead"].value), `подпись «${els["latRead"].value}»`);
  return `ползунок −33.5 → кадр ${φ.toFixed(2)}°, место человека ${былаШирота}°`;
});

check("latHome", "«моя широта» возвращает к месту человека", () => {
  els["latSlide"].value = "80";
  fire("latSlide", "input");
  fire("latHome", "click");
  must(Math.abs(P.state.latlab.latitudeDeg - P.state.observer.latitudeDeg) < 1e-9,
       `после возврата ${P.state.latlab.latitudeDeg}, а человек на ${P.state.observer.latitudeDeg}`);
  must(els["latSlide"].value === String(P.state.observer.latitudeDeg),
       `ручка осталась на ${els["latSlide"].value}`);
  return `вернулись на ${P.state.latlab.latitudeDeg}°`;
});

check("latRail", "выход возвращает обычное небо, восстанавливать нечего", () => {
  els["latSlide"].value = "10";
  fire("latSlide", "input");
  fire("latLab", "click");
  must(!P.state.latlab.active, "опыт не закрылся");
  must(els["latRail"].hidden === true, "полоса широты осталась на экране");
  P.rebuildFrame();
  const φ = К().observerFrame.latitudeDeg;
  must(Math.abs(φ - P.state.observer.latitudeDeg) < 1e-6,
       `после выхода небо строится по ${φ}, а человек на ${P.state.observer.latitudeDeg}`);
  return "небо снова про место человека";
});

check("latRead", "подпись читает хозяина широты, а не свою копию", () => {
  fire("latLab", "click");
  els["latSlide"].value = "0";
  fire("latSlide", "input");
  must(/0\.0°/.test(els["latRead"].value), `на экваторе подпись «${els["latRead"].value}»`);
  must(!/[юсNS]/.test(els["latRead"].value), "у экватора появилось полушарие");
  els["latSlide"].value = "66.5";
  fire("latSlide", "input");
  must(/66\.5°\s*с/.test(els["latRead"].value), `подпись «${els["latRead"].value}»`);
  fire("latLab", "click");
  return "экватор без полушария, север с буквой";
});
