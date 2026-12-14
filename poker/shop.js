import { money } from './cards.js';
import { purchase } from './stats.mjs';
import { btn, close, el, modal, row, text, toast } from './ui.js';

const categories = {
  jackets: {
    label: 'Jackets', shift: 0, mask: 7,
    items: [
      ['Black suit', 0], ['Burgundy suit', 100], ['Midnight suit', 150],
      ['Emerald suit', 200], ['Ivory suit', 250], ['Orange hoodie', 300],
      ['Gold tuxedo', 400], ['Red biker jacket', 500],
    ],
  },
  hats: {
    label: 'Hats', shift: 3, mask: 3,
    items: [['No hat', 0], ['Black fedora', 100], ['Burgundy ball cap', 125], ['Gold crown', 250]],
  },
  eyewear: {
    label: 'Eyewear', shift: 5, mask: 3,
    items: [['No eyewear', 0], ['Black shades', 75], ['Gold aviators', 150], ['Round glasses', 100]],
  },
};

const categoryNames = Object.keys(categories);
const itemData = (key, id) => {
  const [name, price] = categories[key].items[id];
  return { name, price, id };
};
const part = (outfit, key) => {
  const { shift, mask } = categories[key];
  return (outfit >> shift) & mask;
};
const setPart = (outfit, key, value) => {
  const { shift, mask } = categories[key];
  return (outfit & ~(mask << shift)) | (value << shift);
};

function portraitPreview(prefs, outfit, yaw) {
  const face = el('span', 'avatar wardrobe-face');
  face.setAttribute('role', 'img');
  face.setAttribute('aria-label', 'Wardrobe preview');
  const canvas = el('canvas');
  canvas.width = 256;
  canvas.height = 256;
  face.append(canvas);
  import('./characters.js').then(({ portrait }) => {
    if (typeof portrait === 'function' && canvas.isConnected) portrait(canvas, { ...prefs.profile, outfit }, yaw);
  }).catch(() => {});
  return face;
}

export function shop(prefs, save) {
  let tab = 'jackets';
  let trial = prefs.profile.outfit;
  let selected = part(trial, tab);
  let yaw = 0;

  function persist(message) {
    if(prefs.solo)prefs.solo.state.players[0].outfit=prefs.profile.outfit;
    save?.();
    if (message) toast(message);
  }

  function render() {
    const category = categories[tab];
    const choice = itemData(tab, selected);
    const preview = el('section', 'wardrobe-preview');
    preview.append(portraitPreview(prefs, trial, yaw));
    const rotate = row(
      btn('Rotate left', () => { yaw -= Math.PI / 8; render(); }, 'text-button'),
      btn('Rotate right', () => { yaw += Math.PI / 8; render(); }, 'text-button'),
    );
    rotate.classList.add('wardrobe-rotate');
    preview.append(rotate);

    const balance = el('div', 'wardrobe-wallet');
    balance.append(el('span', 'caps', 'Chip balance'), el('strong', '', money(prefs.chips)));
    const tabs = el('div', 'wardrobe-tabs');
    for (const key of categoryNames) {
      const button = btn(categories[key].label, () => {
        tab = key;
        selected = part(trial, key);
        render();
      });
      button.setAttribute('aria-pressed', key === tab);
      tabs.append(button);
    }

    const items = el('div', 'wardrobe-items');
    category.items.forEach(([name, price], id) => {
      const item = el('article', 'wardrobe-item');
      if (id === selected) item.classList.add('selected');
      const swatch = el('span', `wardrobe-swatch wardrobe-${tab}-${id}`);
      swatch.setAttribute('aria-hidden', 'true');
      const heading = el('strong', '', name);
      const status = el('small', '', prefs.owned[tab].includes(id) ? 'Owned' : money(price));
      const choose = btn(id === selected ? 'Trying on' : 'Try on', () => {
        selected = id;
        trial = setPart(trial, tab, id);
        render();
      }, id === selected ? 'selected' : '');
      choose.setAttribute('aria-label', `Try on ${name}`);
      item.append(swatch, heading, status, choose);
      items.append(item);
    });

    const actions = el('div', 'wardrobe-actions');
    const selectedOwned = prefs.owned[tab].includes(selected);
    const commitSelected = () => {
      prefs.profile.outfit = setPart(prefs.profile.outfit, tab, selected);
    };
    if (!selectedOwned) {
      const affordable = prefs.solo ? prefs.chips > choice.price : prefs.chips >= choice.price;
      const buy = btn(affordable ? `Buy & equip · ${money(choice.price)}` : 'Not enough chips', () => {
        if (!purchase(prefs, tab, selected, choice.price)) return;
        commitSelected();
        persist(`Bought ${choice.name}`);
        render();
      }, 'primary');
      buy.disabled = !affordable;
      actions.append(buy);
    } else {
      const worn = selected === part(prefs.profile.outfit, tab);
      const equip = btn(worn ? 'Equipped' : 'Equip ' + choice.name, () => {
        commitSelected();
        persist('Wardrobe updated');
        render();
      }, 'primary');
      equip.disabled = worn;
      actions.append(equip);
    }
    if (selected && part(prefs.profile.outfit, tab) !== 0) {
      actions.append(btn('Take off', () => {
        trial = setPart(trial, tab, 0);
        selected = 0;
        commitSelected();
        persist('Wardrobe updated');
        render();
      }, 'text-button'));
    }

    modal('shop', 'Wardrobe',
      balance,
      text('Outfits use the same chips you play with. Owned items are free to equip.', 'hint'),
      preview, tabs, actions, items,
      btn('Done', close, 'text-button wardrobe-done'),
    );
    const active = items.querySelector('.selected');
    if (active && active.offsetTop) items.scrollTop = active.offsetTop - items.offsetTop - 4;
  }

  render();
}
