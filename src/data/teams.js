// Team, player, stadium, Hyper Strike, and difficulty data. All stats 0-100.
// Non-commercial fan project. Procedural kits, crests, and minifig appearances.

export const TEAM_ORDER = ['FCB', 'BVB', 'RMA', 'BAR', 'MCI', 'LIV', 'PSG', 'ARS'];

export const TEAMS = {
  FCB: {
    key: 'FCB', name: 'FC Bayern München', short: 'FCB',
    color: '#DC052D', color2: '#FFFFFF', text: '#FFFFFF',
    crest: { type: 'lozenge', c1: '#0066B2', c2: '#FFFFFF', ring: '#DC052D' },
    stadium: {
      name: 'Allianz Arena',
      farLed: '  FC BAYERN MÜNCHEN  •  MIA SAN MIA  •  LEGO STRIKERS 5v5  •  ALLIANZ ARENA  •',
      nearLed: '  MIA SAN MIA  •  PACK MA\'S!  •  FC BAYERN  •  STERN DES SÜDENS  •',
      goalText: 'TOOOOR!',
      fanCols: ['#DC052D', '#DC052D', '#FFFFFF', '#DC052D', '#B0031F'],
      panelRgb: [230, 20, 48],
      hornFreqs: [87.3, 110, 130.8, 174.6, 220],
    },
    hyper: { name: 'Mia San Meteor', color: '#FF2A4B', color2: '#FFF2A6', style: 'meteor' },
    kit: { shirt: '#DC052D', shirtDark: '#9E0420', stripe: '#FFFFFF', sleeve: '#FFFFFF', shorts: '#F2F2F2', number: '#FFFFFF', socks: '#DC052D' },
    altKit: { shirt: '#F5F7FA', shirtDark: '#C9D0DC', stripe: '#DC052D', sleeve: '#DC052D', shorts: '#1C2230', number: '#DC052D', socks: '#F5F7FA' },
    gkKit: { shirt: '#26292E', shirtDark: '#15171A', stripe: '#39FF14', sleeve: '#26292E', shorts: '#26292E', number: '#39FF14', socks: '#26292E', glove: '#39FF14' },
    players: [
      { id: 'neuer', name: 'Neuer', num: 1, role: 'GK', speed: 64, shoot: 45, pass: 82, dribble: 48, tackle: 62, reflex: 94, hair: { style: 'short', color: '#D9B25F' }, face: 'focused' },
      { id: 'davies', name: 'Davies', num: 19, role: 'LB', speed: 97, shoot: 64, pass: 76, dribble: 85, tackle: 79, hair: { style: 'buzz', color: '#1A1A1A' }, face: 'grin' },
      { id: 'kimmich', name: 'Kimmich', num: 6, role: 'CM', speed: 74, shoot: 78, pass: 94, dribble: 81, tackle: 84, hair: { style: 'side', color: '#C79A4B' }, face: 'serious' },
      { id: 'musiala', name: 'Musiala', num: 42, role: 'CAM', speed: 88, shoot: 82, pass: 85, dribble: 96, tackle: 58, hair: { style: 'curly', color: '#2B1B12' }, face: 'smile' },
      { id: 'kane', name: 'Kane', num: 9, role: 'ST', speed: 76, shoot: 97, pass: 86, dribble: 81, tackle: 50, hair: { style: 'short', color: '#8A6A3B' }, face: 'determined' },
    ],
  },
  BVB: {
    key: 'BVB', name: 'Borussia Dortmund', short: 'BVB',
    color: '#FDE100', color2: '#111111', text: '#111111',
    crest: { type: 'circle', c1: '#FDE100', c2: '#111111', ring: '#111111' },
    stadium: {
      name: 'Signal Iduna Park',
      farLed: '  BORUSSIA DORTMUND  •  ECHTE LIEBE  •  DIE GELBE WAND  •  LEGO STRIKERS 5v5  •',
      nearLed: '  HEJA BVB!  •  ECHTE LIEBE  •  SCHWARZGELB  •  GELBE WAND  •',
      goalText: 'TOOOOR!',
      fanCols: ['#FDE100', '#FDE100', '#111111', '#FDE100', '#E5C600'],
      panelRgb: [253, 215, 0],
      hornFreqs: [98.0, 123.5, 146.8, 196.0, 246.9],
    },
    hyper: { name: 'Gelbe Wand Thunder', color: '#FDE100', color2: '#FFFFFF', style: 'thunder' },
    kit: { shirt: '#FDE100', shirtDark: '#C9B300', stripe: '#111111', sleeve: '#111111', shorts: '#111111', number: '#111111', socks: '#FDE100' },
    altKit: { shirt: '#1B1D22', shirtDark: '#0D0E12', stripe: '#FDE100', sleeve: '#FDE100', shorts: '#111111', number: '#FDE100', socks: '#1B1D22' },
    gkKit: { shirt: '#2D7DD2', shirtDark: '#1D5A9C', stripe: '#FFFFFF', sleeve: '#2D7DD2', shorts: '#1D5A9C', number: '#FFFFFF', socks: '#2D7DD2', glove: '#FDE100' },
    players: [
      { id: 'kobel', name: 'Kobel', num: 1, role: 'GK', speed: 63, shoot: 42, pass: 74, dribble: 44, tackle: 60, reflex: 90, hair: { style: 'short', color: '#3B2A1A' }, face: 'focused' },
      { id: 'schlotterbeck', name: 'Schlotti', num: 4, role: 'CB', speed: 79, shoot: 58, pass: 76, dribble: 65, tackle: 89, hair: { style: 'side', color: '#4A3420' }, face: 'serious' },
      { id: 'brandt', name: 'Brandt', num: 10, role: 'CM', speed: 78, shoot: 80, pass: 89, dribble: 86, tackle: 66, hair: { style: 'curly', color: '#A8824A' }, face: 'smile' },
      { id: 'adeyemi', name: 'Adeyemi', num: 27, role: 'W', speed: 97, shoot: 77, pass: 73, dribble: 87, tackle: 54, hair: { style: 'curly', color: '#1A1412' }, face: 'grin' },
      { id: 'guirassy', name: 'Guirassy', num: 9, role: 'ST', speed: 82, shoot: 91, pass: 72, dribble: 80, tackle: 54, hair: { style: 'bald', color: '#000000' }, face: 'determined' },
    ],
  },
  RMA: {
    key: 'RMA', name: 'Real Madrid', short: 'RMA',
    color: '#F4F6FA', color2: '#D4AF37', text: '#141A29',
    crest: { type: 'crown', c1: '#FFFFFF', c2: '#D4AF37', ring: '#2B4C9B' },
    stadium: {
      name: 'Santiago Bernabéu',
      farLed: '  REAL MADRID  •  HALA MADRID  •  Y NADA MÁS  •  LEGO STRIKERS 5v5  •',
      nearLed: '  ¡HALA MADRID!  •  LOS BLANCOS  •  BERNABÉU NIGHTS  •  ¡VAMOS!  •',
      goalText: '¡GOOOL!',
      fanCols: ['#FFFFFF', '#FFFFFF', '#E6ECFA', '#D4AF37', '#2B4C9B'],
      panelRgb: [235, 210, 120],
      hornFreqs: [110.0, 138.6, 164.8, 220.0, 277.2],
    },
    hyper: { name: 'Galáctico Nova', color: '#FFE066', color2: '#FFFFFF', style: 'nova' },
    kit: { shirt: '#F4F6FA', shirtDark: '#C8CFD9', stripe: '#D4AF37', sleeve: '#F4F6FA', shorts: '#FFFFFF', number: '#1A2440', socks: '#F4F6FA' },
    altKit: { shirt: '#1E2547', shirtDark: '#12162E', stripe: '#D4AF37', sleeve: '#1E2547', shorts: '#141933', number: '#FFE066', socks: '#1E2547' },
    gkKit: { shirt: '#21A179', shirtDark: '#156E52', stripe: '#FFFFFF', sleeve: '#21A179', shorts: '#156E52', number: '#FFFFFF', socks: '#21A179', glove: '#FFE066' },
    players: [
      { id: 'courtois', name: 'Courtois', num: 1, role: 'GK', speed: 61, shoot: 40, pass: 76, dribble: 45, tackle: 60, reflex: 95, hair: { style: 'short', color: '#4B3624' }, face: 'focused' },
      { id: 'rudiger', name: 'Rüdiger', num: 22, role: 'CB', speed: 86, shoot: 62, pass: 74, dribble: 66, tackle: 93, hair: { style: 'buzz', color: '#141414' }, face: 'determined' },
      { id: 'bellingham', name: 'Bellingham', num: 5, role: 'CM', speed: 84, shoot: 86, pass: 88, dribble: 89, tackle: 82, hair: { style: 'buzz', color: '#1A1412' }, face: 'grin' },
      { id: 'vinicius', name: 'Vini Jr', num: 7, role: 'W', speed: 97, shoot: 86, pass: 81, dribble: 96, tackle: 48, hair: { style: 'buzz', color: '#111111' }, face: 'smile' },
      { id: 'mbappe', name: 'Mbappé', num: 9, role: 'ST', speed: 98, shoot: 95, pass: 82, dribble: 93, tackle: 44, hair: { style: 'buzz', color: '#1A1A1A' }, face: 'determined' },
    ],
  },
  BAR: {
    key: 'BAR', name: 'FC Barcelona', short: 'BAR',
    color: '#A50044', color2: '#004D98', text: '#FFFFFF',
    crest: { type: 'stripes', c1: '#A50044', c2: '#004D98', ring: '#EDBB00' },
    stadium: {
      name: 'Camp Nou',
      farLed: '  FC BARCELONA  •  MÉS QUE UN CLUB  •  VISCA EL BARÇA  •  LEGO STRIKERS 5v5  •',
      nearLed: '  BLAUGRANA  •  TIKI-TAKA  •  FORÇA BARÇA!  •  CAMP NOU  •',
      goalText: '¡GOOOL!',
      fanCols: ['#A50044', '#004D98', '#A50044', '#004D98', '#EDBB00'],
      panelRgb: [165, 20, 120],
      hornFreqs: [82.4, 103.8, 123.5, 164.8, 207.7],
    },
    hyper: { name: 'Tiki-Taka Tempest', color: '#00A3FF', color2: '#FF1E6E', style: 'tempest' },
    kit: { shirt: '#004D98', shirtDark: '#003266', stripe: '#A50044', sleeve: '#A50044', shorts: '#003B75', number: '#EDBB00', socks: '#004D98' },
    altKit: { shirt: '#EDBB00', shirtDark: '#B89100', stripe: '#A50044', sleeve: '#EDBB00', shorts: '#181B24', number: '#181B24', socks: '#EDBB00' },
    gkKit: { shirt: '#FF6B00', shirtDark: '#B84A00', stripe: '#111111', sleeve: '#FF6B00', shorts: '#111111', number: '#111111', socks: '#FF6B00', glove: '#FFFFFF' },
    players: [
      { id: 'terstegen', name: 'Ter Stegen', num: 1, role: 'GK', speed: 63, shoot: 44, pass: 88, dribble: 52, tackle: 58, reflex: 91, hair: { style: 'side', color: '#B58D47' }, face: 'focused' },
      { id: 'kounde', name: 'Koundé', num: 23, role: 'LB', speed: 87, shoot: 60, pass: 80, dribble: 78, tackle: 88, hair: { style: 'curly', color: '#191412' }, face: 'serious' },
      { id: 'pedri', name: 'Pedri', num: 8, role: 'CM', speed: 82, shoot: 75, pass: 95, dribble: 94, tackle: 72, hair: { style: 'short', color: '#2B1E16' }, face: 'smile' },
      { id: 'yamal', name: 'Lamine', num: 19, role: 'CAM', speed: 92, shoot: 83, pass: 87, dribble: 96, tackle: 50, hair: { style: 'curly', color: '#1F1611' }, face: 'grin' },
      { id: 'lewandowski', name: 'Lewy', num: 9, role: 'ST', speed: 76, shoot: 96, pass: 81, dribble: 83, tackle: 48, hair: { style: 'short', color: '#3E2F23' }, face: 'determined' },
    ],
  },
  MCI: {
    key: 'MCI', name: 'Manchester City', short: 'MCI',
    color: '#6CABDD', color2: '#FFFFFF', text: '#0B1D33',
    crest: { type: 'circle', c1: '#6CABDD', c2: '#FFFFFF', ring: '#1C2C5B' },
    stadium: {
      name: 'Etihad Stadium',
      farLed: '  MANCHESTER CITY  •  BLUE MOON  •  CITYZENS  •  LEGO STRIKERS 5v5  •',
      nearLed: '  COME ON CITY!  •  BLUE MOON RISING  •  ETIHAD ARENA  •  MAN CITY  •',
      goalText: 'GOAL!!',
      fanCols: ['#6CABDD', '#6CABDD', '#FFFFFF', '#1C2C5B', '#8CC5F2'],
      panelRgb: [90, 185, 255],
      hornFreqs: [92.5, 116.5, 138.6, 185.0, 233.1],
    },
    hyper: { name: 'Blue Moon Cannon', color: '#4DD8FF', color2: '#FFFFFF', style: 'cannon' },
    kit: { shirt: '#6CABDD', shirtDark: '#4786B8', stripe: '#FFFFFF', sleeve: '#6CABDD', shorts: '#FFFFFF', number: '#1C2C5B', socks: '#6CABDD' },
    altKit: { shirt: '#1C2C5B', shirtDark: '#101A38', stripe: '#6CABDD', sleeve: '#1C2C5B', shorts: '#101A38', number: '#6CABDD', socks: '#1C2C5B' },
    gkKit: { shirt: '#E85D04', shirtDark: '#A84200', stripe: '#FFFFFF', sleeve: '#E85D04', shorts: '#1B1E24', number: '#FFFFFF', socks: '#E85D04', glove: '#4DD8FF' },
    players: [
      { id: 'ederson', name: 'Ederson', num: 31, role: 'GK', speed: 66, shoot: 54, pass: 92, dribble: 56, tackle: 62, reflex: 89, hair: { style: 'buzz', color: '#221B16' }, face: 'grin' },
      { id: 'gvardiol', name: 'Gvardiol', num: 24, role: 'LB', speed: 84, shoot: 72, pass: 81, dribble: 78, tackle: 89, hair: { style: 'short', color: '#3A2A1E' }, face: 'serious' },
      { id: 'rodri', name: 'Rodri', num: 16, role: 'CM', speed: 74, shoot: 84, pass: 95, dribble: 83, tackle: 91, hair: { style: 'short', color: '#3D2E22' }, face: 'focused' },
      { id: 'foden', name: 'Foden', num: 47, role: 'CAM', speed: 87, shoot: 86, pass: 88, dribble: 93, tackle: 58, hair: { style: 'buzz', color: '#3A2E24' }, face: 'smile' },
      { id: 'haaland', name: 'Haaland', num: 9, role: 'ST', speed: 91, shoot: 98, pass: 72, dribble: 77, tackle: 60, hair: { style: 'side', color: '#E8C868' }, face: 'determined' },
    ],
  },
  LIV: {
    key: 'LIV', name: 'Liverpool FC', short: 'LIV',
    color: '#C8102E', color2: '#00B2A9', text: '#FFFFFF',
    crest: { type: 'shield', c1: '#C8102E', c2: '#F6EB61', ring: '#FFFFFF' },
    stadium: {
      name: 'Anfield',
      farLed: '  LIVERPOOL FC  •  YOU\'LL NEVER WALK ALONE  •  ANFIELD  •  LEGO STRIKERS 5v5  •',
      nearLed: '  YNWA  •  THE KOP  •  ALLEZ ALLEZ ALLEZ  •  LIVERPOOL FC  •',
      goalText: 'GOAL!!',
      fanCols: ['#C8102E', '#C8102E', '#FFFFFF', '#9E0B22', '#F6EB61'],
      panelRgb: [220, 20, 40],
      hornFreqs: [87.3, 103.8, 130.8, 174.6, 207.7],
    },
    hyper: { name: 'Anfield Inferno', color: '#FF4500', color2: '#FFE066', style: 'inferno' },
    kit: { shirt: '#C8102E', shirtDark: '#8F0A20', stripe: '#F6EB61', sleeve: '#C8102E', shorts: '#C8102E', number: '#FFFFFF', socks: '#C8102E' },
    altKit: { shirt: '#1E3A34', shirtDark: '#122420', stripe: '#00D2B8', sleeve: '#1E3A34', shorts: '#122420', number: '#FFFFFF', socks: '#1E3A34' },
    gkKit: { shirt: '#7B2CBF', shirtDark: '#521A82', stripe: '#FFFFFF', sleeve: '#7B2CBF', shorts: '#521A82', number: '#FFFFFF', socks: '#7B2CBF', glove: '#F6EB61' },
    players: [
      { id: 'alisson', name: 'Alisson', num: 1, role: 'GK', speed: 63, shoot: 44, pass: 84, dribble: 50, tackle: 62, reflex: 94, hair: { style: 'short', color: '#4A311E' }, face: 'focused' },
      { id: 'vandijk', name: 'Van Dijk', num: 4, role: 'CB', speed: 82, shoot: 68, pass: 84, dribble: 72, tackle: 95, hair: { style: 'buzz', color: '#1F1A17' }, face: 'serious' },
      { id: 'macallister', name: 'Mac Allister', num: 10, role: 'CM', speed: 77, shoot: 82, pass: 90, dribble: 85, tackle: 80, hair: { style: 'short', color: '#8A5632' }, face: 'smile' },
      { id: 'diaz', name: 'L. Díaz', num: 7, role: 'W', speed: 94, shoot: 82, pass: 79, dribble: 91, tackle: 64, hair: { style: 'short', color: '#181412' }, face: 'grin' },
      { id: 'salah', name: 'Salah', num: 11, role: 'ST', speed: 92, shoot: 94, pass: 86, dribble: 92, tackle: 50, hair: { style: 'curly', color: '#1A1412' }, face: 'determined' },
    ],
  },
  PSG: {
    key: 'PSG', name: 'Paris Saint-Germain', short: 'PSG',
    color: '#004170', color2: '#DA291C', text: '#FFFFFF',
    crest: { type: 'circle', c1: '#004170', c2: '#DA291C', ring: '#FFFFFF' },
    stadium: {
      name: 'Parc des Princes',
      farLed: '  PARIS SAINT-GERMAIN  •  ICI C\'EST PARIS  •  PARC DES PRINCES  •  LEGO STRIKERS 5v5  •',
      nearLed: '  ALLEZ PARIS!  •  ICI C\'EST PARIS  •  ROUGE ET BLEU  •  PSG  •',
      goalText: 'BUUUUT!',
      fanCols: ['#004170', '#004170', '#DA291C', '#FFFFFF', '#002C4D'],
      panelRgb: [30, 110, 230],
      hornFreqs: [103.8, 130.8, 155.6, 207.7, 261.6],
    },
    hyper: { name: 'Eiffel Flare', color: '#FF2E63', color2: '#38BDF8', style: 'flare' },
    kit: { shirt: '#004170', shirtDark: '#002745', stripe: '#DA291C', sleeve: '#004170', shorts: '#002E52', number: '#FFFFFF', socks: '#004170' },
    altKit: { shirt: '#F0F4F8', shirtDark: '#C4D0DC', stripe: '#DA291C', sleeve: '#004170', shorts: '#004170', number: '#004170', socks: '#F0F4F8' },
    gkKit: { shirt: '#2DC653', shirtDark: '#1E8A38', stripe: '#111111', sleeve: '#2DC653', shorts: '#1E8A38', number: '#111111', socks: '#2DC653', glove: '#FFFFFF' },
    players: [
      { id: 'donnarumma', name: 'Donnarumma', num: 99, role: 'GK', speed: 60, shoot: 38, pass: 72, dribble: 42, tackle: 58, reflex: 93, hair: { style: 'short', color: '#221A14' }, face: 'focused' },
      { id: 'hakimi', name: 'Hakimi', num: 2, role: 'LB', speed: 96, shoot: 74, pass: 81, dribble: 84, tackle: 82, hair: { style: 'short', color: '#1A1614' }, face: 'grin' },
      { id: 'vitinha', name: 'Vitinha', num: 17, role: 'CM', speed: 82, shoot: 80, pass: 92, dribble: 90, tackle: 76, hair: { style: 'short', color: '#33241A' }, face: 'smile' },
      { id: 'barcola', name: 'Barcola', num: 29, role: 'W', speed: 94, shoot: 80, pass: 79, dribble: 91, tackle: 54, hair: { style: 'curly', color: '#181412' }, face: 'smile' },
      { id: 'dembele', name: 'Dembélé', num: 10, role: 'ST', speed: 95, shoot: 86, pass: 85, dribble: 95, tackle: 48, hair: { style: 'buzz', color: '#151210' }, face: 'determined' },
    ],
  },
  ARS: {
    key: 'ARS', name: 'Arsenal FC', short: 'ARS',
    color: '#EF0107', color2: '#FFFFFF', text: '#FFFFFF',
    crest: { type: 'shield', c1: '#EF0107', c2: '#063672', ring: '#9C824A' },
    stadium: {
      name: 'Emirates Stadium',
      farLed: '  ARSENAL FC  •  NORTH LONDON FOREVER  •  COYG  •  LEGO STRIKERS 5v5  •',
      nearLed: '  COME ON YOU GUNNERS!  •  ARSENAL  •  VICTORIA CONCORDIA CRESCIT  •',
      goalText: 'GOAL!!',
      fanCols: ['#EF0107', '#EF0107', '#FFFFFF', '#063672', '#B50005'],
      panelRgb: [239, 10, 20],
      hornFreqs: [82.4, 98.0, 123.5, 164.8, 196.0],
    },
    hyper: { name: 'Gunner Blitz', color: '#FF3B30', color2: '#FACC15', style: 'blitz' },
    kit: { shirt: '#EF0107', shirtDark: '#B30005', stripe: '#063672', sleeve: '#FFFFFF', shorts: '#FFFFFF', number: '#FFFFFF', socks: '#EF0107' },
    altKit: { shirt: '#1B1F26', shirtDark: '#0D1014', stripe: '#38BDF8', sleeve: '#1B1F26', shorts: '#0D1014', number: '#FACC15', socks: '#1B1F26' },
    gkKit: { shirt: '#B5E48C', shirtDark: '#76C893', stripe: '#111111', sleeve: '#B5E48C', shorts: '#184E77', number: '#111111', socks: '#B5E48C', glove: '#EF0107' },
    players: [
      { id: 'raya', name: 'Raya', num: 22, role: 'GK', speed: 65, shoot: 44, pass: 84, dribble: 52, tackle: 60, reflex: 91, hair: { style: 'short', color: '#2E2018' }, face: 'focused' },
      { id: 'saliba', name: 'Saliba', num: 2, role: 'CB', speed: 85, shoot: 56, pass: 80, dribble: 74, tackle: 94, hair: { style: 'buzz', color: '#141414' }, face: 'serious' },
      { id: 'rice', name: 'Rice', num: 41, role: 'CM', speed: 82, shoot: 80, pass: 86, dribble: 81, tackle: 92, hair: { style: 'short', color: '#4A3624' }, face: 'determined' },
      { id: 'odegaard', name: 'Ødegaard', num: 8, role: 'CAM', speed: 81, shoot: 83, pass: 94, dribble: 91, tackle: 66, hair: { style: 'side', color: '#C9A45A' }, face: 'smile' },
      { id: 'saka', name: 'Saka', num: 7, role: 'ST', speed: 91, shoot: 89, pass: 86, dribble: 92, tackle: 60, hair: { style: 'buzz', color: '#141414' }, face: 'grin' },
    ],
  },
};

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function colorDist(a, b) {
  const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

// Compute team summary ratings (0-99) for the team selector cards.
export function teamRatings(team) {
  const out = team.players.filter(p => p.role !== 'GK');
  const avg = (k) => Math.round(out.reduce((s, p) => s + (p[k] || 60), 0) / out.length);
  return { spd: avg('speed'), sht: avg('shoot'), pas: avg('pass'), phy: avg('tackle') };
}

// Build runtime match kit & color map for any Home vs Away pair, auto-swapping away kit on clash.
export function resolveMatchKits(homeKey, awayKey) {
  const h = TEAMS[homeKey] || TEAMS.FCB;
  const a = TEAMS[awayKey] || TEAMS.BVB;
  const clash = homeKey === awayKey || colorDist(h.kit.shirt, a.kit.shirt) < 115;
  const awayKit = clash ? a.altKit : a.kit;
  const awayColor = clash ? awayKit.shirt : a.color;
  const awayText = colorDist(awayColor, '#FFFFFF') < 160 ? '#111111' : '#FFFFFF';
  return {
    clash,
    home: { ...h, slot: 'home', activeKit: h.kit, uiColor: h.color, uiText: h.text },
    away: { ...a, slot: 'away', activeKit: awayKit, uiColor: awayColor, uiText: awayText },
  };
}

// Formation home slots in "attack-normalised" coords: fx in [-1 (own goal) .. 1 (opp goal)], fy in [-1..1].
export const FORMATION = {
  GK:  { def: [-0.93, 0.0],  att: [-0.86, 0.0] },
  LB:  { def: [-0.55, -0.45], att: [0.22, -0.72] },
  CB:  { def: [-0.60, 0.05],  att: [-0.05, 0.08] },
  CM:  { def: [-0.35, 0.20],  att: [0.24, 0.16] },
  CAM: { def: [-0.10, 0.35],  att: [0.58, 0.36] },
  W:   { def: [-0.15, -0.55], att: [0.58, -0.60] },
  ST:  { def: [0.08, -0.05],  att: [0.80, -0.05] },
};

export const DIFFICULTY = {
  amateur: {
    label: 'Amateur', aiReaction: 0.48, aiPassAcc: 0.72, aiShootAcc: 0.58, pressAggro: 0.38,
    gkError: 0.92, gkReactMul: 1.55, aiSpeedMul: 0.87, tackleSkill: 0.62, shootRange: 0.85,
    itemChance: 0.35, hyperChance: 0.15, dekeChance: 0.1,
  },
  bundesliga: {
    label: 'Bundesliga', aiReaction: 0.26, aiPassAcc: 0.86, aiShootAcc: 0.74, pressAggro: 0.72,
    gkError: 0.52, gkReactMul: 1.08, aiSpeedMul: 0.97, tackleSkill: 0.86, shootRange: 1.0,
    itemChance: 0.65, hyperChance: 0.45, dekeChance: 0.28,
  },
  ucl: {
    label: 'Champions League', aiReaction: 0.13, aiPassAcc: 0.94, aiShootAcc: 0.86, pressAggro: 1.0,
    gkError: 0.28, gkReactMul: 0.8, aiSpeedMul: 1.04, tackleSkill: 1.05, shootRange: 1.15,
    itemChance: 0.9, hyperChance: 0.75, dekeChance: 0.48,
  },
};

export const HALF_SECONDS = 120;
