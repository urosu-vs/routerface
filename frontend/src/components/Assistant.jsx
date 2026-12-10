import { useState } from 'react';
import { Chat, Close, Send } from './Icons';

// Pomočnik s pripravljenimi odgovori (brez AI). Prepozna ključne besede in
// ponudi gumb, ki uporabnika pelje na pravo stran.
const TOPICS = {
  add: { text: 'Napravo dodaš v nekaj korakih:', steps: ['Na nadzorni plošči klikni »Dodaj napravo«.', 'Izberi tip: Router, Switch ali Dostopna točka.', 'Vpiši ime, IP naslov in geslo naprave – najdeš ga na nalepki.', 'Klikni »Poveži« in počakaj nekaj sekund.'], action: ['Odpri dodajanje naprave', 'add'] },
  block: { text: 'Napravi onemogočiš internet tako:', steps: ['Odpri router, na katerega je naprava povezana.', 'Klikni zavihek »Povezane naprave«.', 'Ob napravi klikni »Blokiraj« in potrdi.'], action: ['Pokaži povezane naprave', 'clients'] },
  unblock: { text: 'Blokirano napravo spustiš nazaj tako:', steps: ['Odpri router in zavihek »Povezane naprave«.', 'Ob napravi z oznako »Blokirano« klikni »Odblokiraj«.'], action: ['Pokaži povezane naprave', 'clients'] },
  reboot: { text: 'Ponovni zagon pogosto reši počasen ali prekinjen internet:', steps: ['Odpri napravo na nadzorni plošči.', 'V kartici »Upravljanje« klikni »Ponovno zaženi«.', 'Potrdi – naprava bo nekaj časa nedosegljiva.'], action: ['Odpri napravo', 'overview'] },
  ports: { text: 'Preusmeritev vrat odpre dostop od zunaj, npr. za strežnik igre:', steps: ['Odpri router in zavihek »Preusmeritev vrat«.', 'Klikni »Dodaj pravilo«.', 'Vpiši ime, vrata in ciljni IP ter izberi TCP ali UDP.', 'Klikni »Shrani pravilo«.'], action: ['Odpri preusmeritev vrat', 'ports'] },
  remove: { text: 'Napravo odstraniš iz RouterFace tako:', steps: ['Odpri napravo.', 'V kartici »Upravljanje« spodaj klikni »Odstrani napravo«.', 'Potrdi. Na sami napravi se nič ne spremeni.'], action: ['Odpri napravo', 'overview'] },
  account: { text: 'Za odjavo klikni »Odjava« desno zgoraj. Tvoje naprave so shranjene v bazi, zato jih vidiš, kjerkoli se prijaviš.' },
  hello: { text: 'Živjo! Sem pomočnik RouterFace. Pomagam ti najti pravo mesto v aplikaciji. Izberi temo spodaj ali napiši vprašanje.' },
  thanks: { text: 'Ni za kaj! Če potrebuješ še kaj, kar vprašaj.' },
  unknown: { text: 'Tega žal ne razumem. Pomagam lahko z dodajanjem naprav, blokiranjem, ponovnim zagonom, preusmeritvijo vrat in odstranjevanjem naprav. Izberi temo spodaj.' }
};

export function classify(text) {
  const n = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const has = (...ws) => ws.some(w => n.includes(w));
  if (has('odblok', 'spusti nazaj')) return 'unblock';
  if (has('blok', 'preprec', 'neznan', 'vsiljiv', 'onemogoc')) return 'block';
  if (has('port', 'vrat', 'preusmer', 'streznik', 'igr', 'minecraft', 'forward')) return 'ports';
  if (has('zagon', 'zazen', 'reboot', 'restart', 'pocas', 'ne dela', 'ne deluje')) return 'reboot';
  if (has('odstran', 'izbris', 'zbris', 'brisi', 'delete')) return 'remove';
  if (has('dodaj', 'dodam', 'nov ', 'nova', 'router', 'switch', 'dostopn', 'wifi', 'wi-fi', 'povezem')) return 'add';
  if (has('odjav', 'geslo', 'racun', 'prijav', 'registr')) return 'account';
  if (has('hvala', 'super')) return 'thanks';
  if (has('zivjo', 'zdravo', 'hej', 'hello', 'pozdrav', 'pomoc')) return 'hello';
  return 'unknown';
}

const CHIPS = ['Kako dodam router?', 'Kako blokiram napravo?', 'Ponovni zagon', 'Odpri vrata za igro', 'Odstrani napravo'];

export default function Assistant({ onGo }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([{ from: 'bot', ...TOPICS.hello }]);
  const [input, setInput] = useState('');

  function send(text) {
    const t = text.trim();
    if (!t) return;
    setMsgs(m => [...m, { from: 'me', text: t }, { from: 'bot', ...TOPICS[classify(t)] }]);
    setInput('');
  }

  function go(kind) {
    const reply = onGo(kind);         // vrne sporočilo, če poti ni mogoče odpreti
    if (reply) setMsgs(m => [...m, { from: 'bot', ...reply }]);
    else setOpen(false);
  }

  if (!open) return <button className="help-btn" onClick={() => setOpen(true)} aria-label="Odpri pomočnika"><Chat size={20} />Pomoč</button>;

  return (
    <section className="chat" aria-label="Pomočnik RouterFace">
      <div className="chat-head">
        <div className="dev-icon" style={{ width: 36, height: 36, borderRadius: 18, background: '#1D4ED8', color: '#fff' }}><Chat size={20} /></div>
        <div className="grow"><strong>Pomočnik RouterFace</strong><small>Odgovori takoj in te pelje na pravo stran</small></div>
        <button className="icon-btn" style={{ border: 'none' }} onClick={() => setOpen(false)} aria-label="Zapri pomočnika"><Close size={20} /></button>
      </div>
      <div className="chat-log" role="log" aria-live="polite">
        {[...msgs].reverse().map((m, i) => (
          <div key={msgs.length - i} className={'msg ' + m.from}>
            <span>{m.text}</span>
            {m.steps && <ol>{m.steps.map(s => <li key={s}>{s}</li>)}</ol>}
            {m.action && <button className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => go(m.action[1])}>{m.action[0]} →</button>}
          </div>
        ))}
      </div>
      <div className="chips">{CHIPS.map(c => <button key={c} className="chip" onClick={() => send(c)}>{c}</button>)}</div>
      <form className="chat-input" onSubmit={e => { e.preventDefault(); send(input); }}>
        <input aria-label="Tvoje vprašanje" value={input} onChange={e => setInput(e.target.value)} placeholder="npr. kako blokiram napravo?" />
        <button className="btn btn-primary" style={{ width: 44, padding: 0 }} aria-label="Pošlji"><Send size={18} /></button>
      </form>
    </section>
  );
}
