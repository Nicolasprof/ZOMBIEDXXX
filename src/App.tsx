import React, { useEffect, useRef, useState } from 'react';
import {
  Trash2,
  Upload,
  Crosshair,
  Users,
  AlertCircle,
  Download,
  ArrowLeftRight,
  FileUp,
  ShoppingBag,
  DollarSign,
  Medal,
  Watch,
  Diamond,
  Link2
} from 'lucide-react';

// -----------------------------------------------------------------------------
// CONSTANTS AND TYPES
//
// This file implements a simple simulation game reminiscent of the projects
// requested by the user. The code has been rewritten from scratch for this
// "robust" version: characters have slender limbs and random outfits, the
// background sports a gradient sky and a glowing store building, and the
// inventory and shop mechanics are preserved. Although it remains a 2D
// canvas-based game, care has been taken to improve the visual fidelity
// within the constraints of HTML5 canvas.

// Keys used to persist data in localStorage. Changing these values will
// invalidate existing saves but otherwise has no effect on game logic.
const STORAGE_KEY = 'robust_walkers';
const INV_KEY = 'robust_inventory';
const MONEY_KEY = 'robust_money';
const KILLS_KEY = 'robust_kills';
const MEDALS_KEY = 'robust_medals';

// Colour palette. The sky uses a vertical gradient defined by these two
// colours. Buildings, sidewalk and road colours remain muted to let the
// characters stand out. Text boxes use a semi-transparent dark background.
const COLOURS = {
  skyTop: '#FFB347',
  skyBottom: '#87CEEB',
  road: '#2A2A2A',
  sidewalk: '#999999',
  building: ['#555566', '#665555', '#556655', '#606080', '#4A4A6A'],
  textBg: 'rgba(0, 0, 0, 0.8)',
  text: '#FFFFFF'
};

// Possible skin tones and hair colours. When spawning a new walker these
// arrays are sampled at random. Feel free to extend these lists for more
// variety.
const SKIN_TONES = ['#FFDCB1', '#E0AC69', '#8D5524', '#C68642', '#F1C27D', '#FFAD60'];
const HAIR_COLOURS = ['#000000', '#4A321F', '#B55239', '#E6CEA0', '#555555', '#F0E68C'];

// Zombie palette: when zombies mode is enabled every walker is spawned with
// greenish or greyish skin and tattered clothing. Colours are muted to
// reinforce the undead aesthetic. Feel free to adjust these arrays for
// different styles of zombies.
const ZOMBIE_SKINS = ['#A0C48A', '#809A60', '#8FAF6B', '#B0C29D', '#6E8A5E'];
const ZOMBIE_TOPS = ['#7B3233', '#5A3D2B', '#4D3F39', '#503C38', '#692F24'];
const ZOMBIE_BOTTOMS = ['#342E29', '#283339', '#4A3E36', '#383434', '#493833'];
const ZOMBIE_SHOES = ['#2E2E2E', '#4D4D4D', '#3B3B3B'];

// Gender and outfit definitions. Outfits differ slightly between genders: men
// wear either pants or shorts, women wear dresses or skirt ensembles. These
// are only used to drive drawing logic; they do not affect behaviour.
type Gender = 'male' | 'female';
type HairStyle = 'bald' | 'short' | 'spikey' | 'parted' | 'long' | 'ponytail' | 'bob' | 'afro';
type Accessory = 'none' | 'glasses' | 'beard' | 'necklace';
type OutfitType = 'pants' | 'shorts' | 'dress' | 'skirt';

interface Walker {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gender: Gender;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  accessory: Accessory;
  heightMod: number;
  widthMod: number;
  scale: number;
  walkingFrame: number;
  targetX: number;
  state: 'idle' | 'walking';
  // Crossing behaviour
  crossing?: boolean;
  targetY?: number;
  // Outfit and colours
  outfitType: OutfitType;
  topColor: string;
  bottomColor: string;
  shoeColor: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  type: 'bone' | 'blood' | 'smoke' | 'light';
  rotation: number;
  rotSpeed: number;
  scale: number;
}

interface Car {
  x: number;
  y: number;
  speed: number;
  colour: string;
  width: number;
  type: 'sedan' | 'truck';
  headlights: boolean;
}

interface Angel {
  id: string;
  name: string;
  x: number;
  y: number;
  vy: number;
  state: 'rising' | 'hovering';
}

interface StoreItem {
  id: string;
  name: string;
  price: number;
  colour: string;
  // Icon component used for display in the shop and inventory. Icons are
  // imported from lucide-react above. If you add new items be sure to
  // import the corresponding icon and update this property.
  icon: React.ComponentType<{ size?: number; color?: string }>;
}

// A small catalogue of luxury items. Each item has a unique ID, a display
// name, a price and a representative colour. Additional items can be added
// easily. The shop selects a subset of these each day based on the date.
const ITEM_CATALOG: StoreItem[] = [
  {
    id: 'rolex',
    name: 'Relógio Rolex',
    price: 500,
    colour: '#FFD700',
    icon: Watch
  },
  {
    id: 'rm',
    name: 'Relógio RM',
    price: 1200,
    colour: '#C0C0C0',
    icon: Watch
  },
  {
    id: 'patek',
    name: 'Patek Philippe',
    price: 1500,
    colour: '#DAA520',
    icon: Watch
  },
  {
    id: 'ring',
    name: 'Anel de Diamante',
    price: 800,
    colour: '#E5E4E2',
    icon: Diamond
  },
  {
    id: 'necklace',
    name: 'Colar de Ouro',
    price: 700,
    colour: '#D4AF37',
    icon: Link2
  },
  {
    id: 'bracelet',
    name: 'Bracelete Cartier',
    price: 900,
    colour: '#B8860B',
    icon: Link2
  },
  {
    id: 'bag',
    name: 'Bolsa de Luxo',
    price: 2000,
    colour: '#8B4513',
    icon: ShoppingBag
  }
];

// -----------------------------------------------------------------------------
// MAIN COMPONENT

export default function App() {
  // Refs to the canvas and container. The canvas is used for all drawing
  // operations. The container provides size information for responsive
  // scaling when the window resizes.
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number>();

  // Mutable game state stored outside of React to avoid causing frequent
  // re-renders. We use refs to preserve values across renders. When the
  // underlying arrays change and we need to update UI (e.g. count of
  // inhabitants), we call setState functions explicitly.
  const walkersRef = useRef<Walker[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const carsRef = useRef<Car[]>([]);
  const angelsRef = useRef<Angel[]>([]);
  const mouseRef = useRef({ x: 0, y: 0 });
  const cameraRef = useRef({ x: 0, targetX: 0 });
  const keysRef = useRef<{ [key: string]: boolean }>({});

  // React state used for UI elements. Changing these values triggers a
  // re-render of the overlay components but does not affect the canvas.
  const [count, setCount] = useState(0);
  const [mode, setMode] = useState<'view' | 'aim'>('view');
  const [shake, setShake] = useState(0);
  const [bloodOverlay, setBloodOverlay] = useState(0);
  const [money, setMoney] = useState(0);
  const [kills, setKills] = useState(0);
  const [medals, setMedals] = useState(0);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [inventory, setInventory] = useState<StoreItem[]>([]);
  const [storeOpen, setStoreOpen] = useState(false);

  // -------------------------------------------------------------------------
  // Helper functions for randomisation and gender detection

  // Determine gender based on the filename. We strip directory components
  // and extensions, normalise diacritics and use simple heuristics. Names
  // ending in 'a' are assumed female, names ending in 'o' male. Keyword lists
  // catch common names and titles.
  const detectGender = (filename: string): Gender => {
    const baseName = filename.replace(/\\/g, '/').split('/').pop()?.split('.')[0] ?? '';
    const clean = baseName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const maleKeywords = [
      'homem',
      'man',
      'male',
      'menino',
      'boy',
      'pai',
      'sr',
      'mr',
      'senhor',
      'dr',
      'joao',
      'pedro',
      'carlos',
      'lucas',
      'gabriel',
      'paulo',
      'matheus',
      'felipe',
      'bruno',
      'rodrigo',
      'gustavo',
      'andre',
      'marcos',
      'rafael',
      'daniel',
      'marcelo',
      'eduardo',
      'guilherme',
      'leandro',
      'tiago',
      'ricardo',
      'luciano',
      'jorge',
      'fernando',
      'fabio',
      'leonardo',
      'alexandre',
      'caio',
      'vitor',
      'thiago',
      'avo',
      'tio',
      'filho',
      'neto',
      'sobrinho',
      'marido',
      'namorado'
    ];
    const femaleKeywords = [
      'mulher',
      'woman',
      'female',
      'menina',
      'girl',
      'mae',
      'sra',
      'mrs',
      'ms',
      'senhora',
      'dra',
      'maria',
      'ana',
      'julia',
      'clara',
      'fernanda',
      'patricia',
      'aline',
      'sandra',
      'camila',
      'amanda',
      'bruna',
      'jessica',
      'leticia',
      'beatriz',
      'larissa',
      'mariana',
      'vanessa',
      'carol',
      'caroline',
      'carolina',
      'dani',
      'daniela',
      'gabriela',
      'renata',
      'avo',
      'tia',
      'filha',
      'neta',
      'sobrinha',
      'esposa',
      'namorada'
    ];
    if (maleKeywords.some((k) => clean.includes(k))) return 'male';
    if (femaleKeywords.some((k) => clean.includes(k))) return 'female';
    const letters = clean.match(/[a-z]+/g);
    if (letters && letters.length > 0) {
      const lastWord = letters[letters.length - 1];
      const lastChar = lastWord[lastWord.length - 1];
      if (lastChar === 'a') return 'female';
      if (lastChar === 'o') return 'male';
    }
    return Math.random() > 0.5 ? 'male' : 'female';
  };

  const getRandomHair = (gender: Gender): HairStyle => {
    if (gender === 'male') {
      const styles: HairStyle[] = ['bald', 'short', 'spikey', 'parted', 'afro'];
      return styles[Math.floor(Math.random() * styles.length)];
    } else {
      const styles: HairStyle[] = ['long', 'ponytail', 'bob', 'afro', 'short'];
      return styles[Math.floor(Math.random() * styles.length)];
    }
  };
  const getRandomAccessory = (gender: Gender): Accessory => {
    const chance = Math.random();
    if (chance > 0.7) {
      if (gender === 'male') {
        return Math.random() > 0.5 ? 'beard' : 'glasses';
      } else {
        return Math.random() > 0.5 ? 'necklace' : 'glasses';
      }
    }
    return 'none';
  };

  // -------------------------------------------------------------------------
  // Persistent state management

  // Save the current list of walkers to localStorage and update the inhabitant
  // count. This should be called whenever walkersRef.current changes.
  const saveGame = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(walkersRef.current));
    setCount(walkersRef.current.length);
  };

  // Persist inventory whenever it changes. This allows the showcase to
  // remember purchased items across sessions.
  useEffect(() => {
    localStorage.setItem(INV_KEY, JSON.stringify(inventory));
  }, [inventory]);

  // Persist money, kills and medals to localStorage. These effects run
  // whenever the respective state changes.
  useEffect(() => {
    localStorage.setItem(MONEY_KEY, money.toString());
  }, [money]);
  useEffect(() => {
    localStorage.setItem(KILLS_KEY, kills.toString());
  }, [kills]);
  useEffect(() => {
    localStorage.setItem(MEDALS_KEY, medals.toString());
  }, [medals]);

  // Export the entire game state. We include walkers, money, kills, medals
  // and inventory so that everything can be restored later. The JSON is
  // encoded and offered as a download via a temporary anchor element.
  const downloadJSON = () => {
    const exportData = {
      walkers: walkersRef.current,
      money,
      kills,
      medals,
      inventory
    };
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(exportData, null, 2));
    const anchor = document.createElement('a');
    anchor.setAttribute('href', dataStr);
    anchor.setAttribute('download', 'cidade_dos_pdfs.json');
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  // Import game state from a JSON file. The user can choose to replace the
  // current state or merge the walkers into the existing city. When merging,
  // new IDs are generated to avoid collisions. Other statistics are only
  // updated when replacing.
  const handleJsonUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) {
          // Legacy format: just walkers
          if (
            window.confirm(
              'Substituir a cidade atual pelo backup? (Cancelar para adicionar os bonecos do backup)'
            )
          ) {
            walkersRef.current = parsed;
          } else {
            const newWalkers = parsed.map((w: any) => ({ ...w, id: crypto.randomUUID() }));
            walkersRef.current = [...walkersRef.current, ...newWalkers];
          }
          setCount(walkersRef.current.length);
          saveGame();
        } else if (parsed && Array.isArray(parsed.walkers)) {
          if (
            window.confirm(
              'Substituir a cidade e estatísticas pelo backup? (Cancelar para adicionar somente os bonecos)'
            )
          ) {
            walkersRef.current = parsed.walkers;
            setMoney(parsed.money ?? 0);
            setKills(parsed.kills ?? 0);
            setMedals(parsed.medals ?? 0);
            if (Array.isArray(parsed.inventory)) {
              setInventory(parsed.inventory);
            }
          } else {
            const newWalkers = parsed.walkers.map((w: any) => ({ ...w, id: crypto.randomUUID() }));
            walkersRef.current = [...walkersRef.current, ...newWalkers];
            if (Array.isArray(parsed.inventory)) {
              setInventory((prev) => [...prev, ...parsed.inventory]);
            }
          }
          setCount(walkersRef.current.length);
          saveGame();
        } else {
          alert('Formato de JSON inválido.');
        }
      } catch (err) {
        console.error(err);
        alert('Erro ao ler JSON. Verifique o arquivo.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  // Handle PDF uploads. Each selected file spawns a new walker at a position
  // relative to the current camera X. Walker attributes are randomised
  // according to gender and outfit rules. After spawning new walkers the
  // game state is saved.
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;
    const newWalkers: Walker[] = [];
    const spawnXStart = Math.max(200, cameraRef.current.x + 300);
    Array.from(files).forEach((file, i) => {
      const gender = detectGender(file.name);
      let outfitType: OutfitType;
      if (gender === 'male') {
        outfitType = Math.random() > 0.5 ? 'pants' : 'shorts';
      } else {
        outfitType = Math.random() > 0.5 ? 'dress' : 'skirt';
      }
      const randomColour = () => `hsl(${Math.random() * 360}, 65%, 45%)`;
      const topColor = randomColour();
      const bottomColor = randomColour();
      const shoeColor = randomColour();
      // Spawn a zombie walker: choose undead colours and ragged clothing. We
      // override the default skin tone with a greenish palette. Hair colour
      // remains random from HAIR_COLOURS for variety (zombies can still have
      // hair), but accessories are retained. Clothing colours are chosen
      // from muted arrays defined above. Top and bottom colours are set
      // regardless of gender/outfit type.
      newWalkers.push({
        id: crypto.randomUUID(),
        name: file.name,
        x: spawnXStart + i * 120,
        y: 500 + Math.random() * 150,
        vx: 0,
        vy: 0,
        gender,
        skinColor: ZOMBIE_SKINS[Math.floor(Math.random() * ZOMBIE_SKINS.length)],
        hairColor: HAIR_COLOURS[Math.floor(Math.random() * HAIR_COLOURS.length)],
        hairStyle: getRandomHair(gender),
        accessory: getRandomAccessory(gender),
        heightMod: 0.9 + Math.random() * 0.2,
        widthMod: 0.9 + Math.random() * 0.2,
        scale: 1,
        walkingFrame: Math.random() * 10,
        targetX: spawnXStart + i * 120,
        state: 'walking',
        outfitType,
        topColor: ZOMBIE_TOPS[Math.floor(Math.random() * ZOMBIE_TOPS.length)],
        bottomColor: ZOMBIE_BOTTOMS[Math.floor(Math.random() * ZOMBIE_BOTTOMS.length)],
        shoeColor: ZOMBIE_SHOES[Math.floor(Math.random() * ZOMBIE_SHOES.length)]
      });
    });
    walkersRef.current = [...walkersRef.current, ...newWalkers];
    saveGame();
    event.target.value = '';
  };

  // Clear all walkers. This does not reset money, kills or medals but
  // empties the city. The camera is reset to the start. A confirmation
  // dialog prevents accidental resets.
  const clearAll = () => {
    if (window.confirm('Resetar cidade?')) {
      walkersRef.current = [];
      cameraRef.current.targetX = 0;
      saveGame();
    }
  };

  // Handle a purchase of an item from the shop. Deducts money, removes the
  // item from today's store and adds it to the inventory.
  const handlePurchase = (item: StoreItem) => {
    if (money < item.price) return;
    setMoney((prev) => prev - item.price);
    setInventory((prev) => [...prev, item]);
    setStoreItems((prev) => prev.filter((i) => i.id !== item.id));
  };

  // -------------------------------------------------------------------------
  // Initialisation

  // On mount: load saved walkers, inventory and statistics from localStorage;
  // spawn some cars; attach event listeners; start the game loop. A shop
  // selection is generated based on the current date. This effect runs once.
  useEffect(() => {
    // Load walkers
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          walkersRef.current = parsed.map((w: any) => {
            // Provide defaults for new properties
            const defaultColour = w.topColor || `hsl(${Math.random() * 360}, 65%, 45%)`;
            const defaultOutfit: OutfitType =
              w.outfitType || (w.gender === 'female' ? 'dress' : 'pants');
            return {
              ...w,
              targetX: w.targetX ?? w.x,
              state: 'walking',
              skinColor: w.skinColor ?? SKIN_TONES[0],
              hairStyle: w.hairStyle ?? 'short',
              accessory: w.accessory ?? 'none',
              hairColor: w.hairColor ?? '#000000',
              heightMod: w.heightMod ?? 1,
              widthMod: w.widthMod ?? 1,
              outfitType: defaultOutfit,
              topColor: w.topColor ?? defaultColour,
              bottomColor: w.bottomColor ?? defaultColour,
              shoeColor: w.shoeColor ?? defaultColour
            } as Walker;
          });
          setCount(walkersRef.current.length);
        }
      } catch (e) {
        console.error('Erro no save', e);
      }
    }
    // Load inventory
    const invSaved = localStorage.getItem(INV_KEY);
    if (invSaved) {
      try {
        const invParsed = JSON.parse(invSaved);
        if (Array.isArray(invParsed)) {
          setInventory(invParsed);
        }
      } catch (e) {
        console.error('Erro ao ler inventário', e);
      }
    }
    // Load statistics
    const mVal = localStorage.getItem(MONEY_KEY);
    const kVal = localStorage.getItem(KILLS_KEY);
    const mdVal = localStorage.getItem(MEDALS_KEY);
    if (mVal !== null && !isNaN(parseInt(mVal))) setMoney(parseInt(mVal));
    if (kVal !== null && !isNaN(parseInt(kVal))) setKills(parseInt(kVal));
    if (mdVal !== null && !isNaN(parseInt(mdVal))) setMedals(parseInt(mdVal));
    // Generate daily store selection. Seed based on date for determinism.
    const daySeed = new Date().toISOString().slice(0, 10);
    let seed = 0;
    for (const char of daySeed) seed += char.charCodeAt(0);
    function random() {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    }
    const available = [...ITEM_CATALOG];
    const daily: StoreItem[] = [];
    while (available.length > 0 && daily.length < 3) {
      const idx = Math.floor(random() * available.length);
      daily.push(available.splice(idx, 1)[0]);
    }
    setStoreItems(daily);
    // Spawn cars
    for (let i = 0; i < 10; i++) spawnCar(Math.random() * 2000);
    // Attach listeners and start loop
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('wheel', handleWheel, { passive: false });
    requestRef.current = requestAnimationFrame(gameLoop);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('wheel', handleWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -------------------------------------------------------------------------
  // Event handlers

  const handleKeyDown = (e: KeyboardEvent) => {
    keysRef.current[e.code] = true;
  };
  const handleKeyUp = (e: KeyboardEvent) => {
    keysRef.current[e.code] = false;
  };
  const handleWheel = (e: WheelEvent) => {
    if (e.ctrlKey) return;
    cameraRef.current.targetX += e.deltaY;
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) {
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }
  };
  const handleCanvasClick = () => {
    if (mode !== 'aim') return;
    const worldX = mouseRef.current.x + cameraRef.current.x;
    const worldY = mouseRef.current.y;
    // Check angels first
    for (let i = angelsRef.current.length - 1; i >= 0; i--) {
      const a = angelsRef.current[i];
      if (
        worldX >= a.x - 40 &&
        worldX <= a.x + 40 &&
        worldY >= a.y - 40 &&
        worldY <= a.y + 40
      ) {
        createLightExplosion(a.x, a.y - 20);
        angelsRef.current.splice(i, 1);
        return;
      }
    }
    // Check walkers
    let hitIndex = -1;
    for (let i = walkersRef.current.length - 1; i >= 0; i--) {
      const w = walkersRef.current[i];
      if (
        worldX >= w.x - 45 &&
        worldX <= w.x + 45 &&
        worldY >= w.y - 130 &&
        worldY <= w.y + 20
      ) {
        hitIndex = i;
        break;
      }
    }
    if (hitIndex !== -1) {
      const target = walkersRef.current[hitIndex];
      createExplosion(target.x, target.y);
      walkersRef.current.splice(hitIndex, 1);
      // Spawn an angel at the target position
      angelsRef.current.push({
        id: target.id,
        name: target.name,
        x: target.x,
        y: target.y - 60,
        vy: -2,
        state: 'rising'
      });
      saveGame();
      setKills((prev) => {
        const newKills = prev + 1;
        if (newKills % 5 === 0) setMedals((m) => m + 1);
        return newKills;
      });
      setMoney((prev) => prev + 50);
    }
  };

  // -------------------------------------------------------------------------
  // World and drawing functions

  // Create a new car at a given X offset. Cars have random colours, speeds
  // and widths. They travel from left to right and respawn off-screen.
  const spawnCar = (xOffset = 0) => {
    const laneY = 380 + Math.random() * 100;
    carsRef.current.push({
      x: xOffset || -200,
      y: laneY,
      speed: 4 + Math.random() * 6,
      colour: `hsl(${Math.random() * 360}, 50%, 40%)`,
      width: 100 + Math.random() * 60,
      type: Math.random() > 0.7 ? 'truck' : 'sedan',
      headlights: Math.random() > 0.5
    });
  };

  // Create an explosion of bones, blood and smoke. Each particle has random
  // velocity and lifetime. The UI overlays are not affected; only the
  // particles are drawn on the canvas.
  const createExplosion = (x: number, y: number) => {
    for (let i = 0; i < 20; i++) {
      particlesRef.current.push({
        x,
        y: y - 50,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 1) * 25 - 10,
        life: 1.5,
        type: 'bone',
        rotation: Math.random() * Math.PI,
        rotSpeed: Math.random() - 0.5,
        scale: 0.8 + Math.random() * 0.5
      });
    }
    for (let i = 0; i < 80; i++) {
      particlesRef.current.push({
        x,
        y: y - 50,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        life: 1.0 + Math.random() * 0.5,
        type: 'blood',
        rotation: 0,
        rotSpeed: 0,
        scale: 1 + Math.random() * 2
      });
    }
    for (let i = 0; i < 10; i++) {
      particlesRef.current.push({
        x,
        y: y - 40,
        vx: (Math.random() - 0.5) * 10,
        vy: -5 - Math.random() * 5,
        life: 2.0,
        type: 'smoke',
        rotation: Math.random() * Math.PI,
        rotSpeed: 0.1,
        scale: 2 + Math.random() * 3
      });
    }
    setShake(30);
    setBloodOverlay(0.6);
  };
  // Create a light explosion when an angel is shot. Emits white particles.
  const createLightExplosion = (x: number, y: number) => {
    for (let i = 0; i < 50; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        life: 1.0 + Math.random() * 0.5,
        type: 'light',
        rotation: 0,
        rotSpeed: 0,
        scale: 1 + Math.random() * 2
      });
    }
  };

  // Draw a single car. Includes simple shading and windows.
  const drawCar = (ctx: CanvasRenderingContext2D, car: Car) => {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(5, 35, car.width, 10);
    // Body
    ctx.fillStyle = car.colour;
    if (car.type === 'truck') {
      ctx.fillRect(0, -40, car.width, 30);
      ctx.fillRect(car.width - 40, -55, 40, 45);
      ctx.fillStyle = '#88CCFF';
      ctx.fillRect(car.width - 35, -50, 25, 15);
    } else {
      ctx.fillRect(0, -25, car.width, 20);
      ctx.beginPath();
      ctx.moveTo(10, -25);
      ctx.lineTo(car.width - 10, -25);
      ctx.lineTo(car.width - 25, -45);
      ctx.lineTo(25, -45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#88CCFF';
      ctx.fillRect(25, -40, car.width - 50, 15);
    }
    // Wheels
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(20, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(car.width - 20, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    // Headlights
    if (car.headlights) {
      ctx.fillStyle = 'rgba(255,255,200,0.7)';
      ctx.beginPath();
      ctx.moveTo(car.width, -15);
      ctx.lineTo(car.width + 120, -35);
      ctx.lineTo(car.width + 120, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  // Draw a walker facing forward. This function takes into account gender,
  // outfit type and randomised colours to produce a stylised character with
  // slender limbs and slight animation. Heads and hair are slightly larger to
  // give a cartoonish appearance.
  const drawWalkerFront = (ctx: CanvasRenderingContext2D, w: Walker) => {
    ctx.save();
    ctx.translate(w.x, w.y);
    const sway = Math.sin(w.walkingFrame) * 5;
    const bounce = Math.abs(Math.sin(w.walkingFrame)) * 4;
    const scale = 0.8 + (w.y / 1000) * 0.4;
    ctx.scale(scale * w.widthMod, scale * w.heightMod);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(sway * 0.01);
    const legLY = Math.sin(w.walkingFrame) > 0 ? -bounce : 0;
    const legRY = Math.sin(w.walkingFrame) < 0 ? -bounce : 0;
    const topColor = w.topColor;
    const bottomColor = w.bottomColor;
    const shoeColor = w.shoeColor;
    if (w.gender === 'male') {
      if (w.outfitType === 'pants') {
        ctx.fillStyle = bottomColor;
        ctx.fillRect(-7, -25 + legLY, 5, 25);
        ctx.fillRect(2, -25 + legRY, 5, 25);
      } else {
        ctx.fillStyle = bottomColor;
        ctx.fillRect(-12, -40 - bounce, 24, 15);
        ctx.fillStyle = w.skinColor;
        ctx.fillRect(-6, -25 + legLY, 4, 25);
        ctx.fillRect(2, -25 + legRY, 4, 25);
      }
      // Shoes
      ctx.fillStyle = shoeColor;
      ctx.beginPath();
      ctx.ellipse(-6, legLY, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(6, legRY, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Torso
      ctx.fillStyle = topColor;
      ctx.fillRect(-14, -55 - bounce, 28, 30);
      if (w.hairColor === '#000000') {
        ctx.fillStyle = '#AA0000';
        ctx.beginPath();
        ctx.moveTo(0, -55 - bounce);
        ctx.lineTo(-3, -35 - bounce);
        ctx.lineTo(3, -35 - bounce);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(-1, -55 - bounce, 2, 30);
      }
      // Arms
      ctx.strokeStyle = topColor;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      const armSway = Math.sin(w.walkingFrame) * 10;
      ctx.beginPath();
      ctx.moveTo(-14, -50 - bounce);
      ctx.lineTo(-20, -30 - bounce + armSway);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14, -50 - bounce);
      ctx.lineTo(20, -30 - bounce - armSway);
      ctx.stroke();
      // Hands
      ctx.fillStyle = w.skinColor;
      ctx.beginPath();
      ctx.arc(-20, -30 - bounce + armSway, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(20, -30 - bounce - armSway, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Female
      if (w.outfitType === 'dress') {
        ctx.fillStyle = topColor;
        ctx.beginPath();
        ctx.moveTo(-12, -55 - bounce);
        ctx.lineTo(12, -55 - bounce);
        ctx.lineTo(20, -25 - bounce);
        ctx.lineTo(-20, -25 - bounce);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = w.skinColor;
        ctx.fillRect(-5, -25 + legLY, 4, 25);
        ctx.fillRect(1, -25 + legRY, 4, 25);
      } else {
        ctx.fillStyle = topColor;
        ctx.fillRect(-12, -55 - bounce, 24, 20);
        ctx.fillStyle = bottomColor;
        ctx.beginPath();
        ctx.moveTo(-12, -35 - bounce);
        ctx.lineTo(12, -35 - bounce);
        ctx.lineTo(18, -20 - bounce);
        ctx.lineTo(-18, -20 - bounce);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = w.skinColor;
        ctx.fillRect(-5, -20 + legLY, 4, 20);
        ctx.fillRect(1, -20 + legRY, 4, 20);
      }
      // Shoes
      ctx.fillStyle = shoeColor;
      ctx.beginPath();
      ctx.ellipse(-5, legLY, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(5, legRY, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Arms
      ctx.strokeStyle = topColor;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      const armSway = Math.sin(w.walkingFrame) * 10;
      ctx.beginPath();
      ctx.moveTo(-12, -50 - bounce);
      ctx.lineTo(-18, -30 - bounce + armSway);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, -50 - bounce);
      ctx.lineTo(18, -30 - bounce - armSway);
      ctx.stroke();
      // Hands
      ctx.fillStyle = w.skinColor;
      ctx.beginPath();
      ctx.arc(-18, -30 - bounce + armSway, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(18, -30 - bounce - armSway, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Necklace
      if (w.accessory === 'necklace') {
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -55 - bounce, 8, 0, Math.PI);
        ctx.stroke();
      }
    }
    // Head
    ctx.fillStyle = w.skinColor;
    ctx.beginPath();
    ctx.arc(0, -65 - bounce, 16, 0, Math.PI * 2);
    ctx.fill();
    // Beard remains unchanged for zombies with beards
    if (w.accessory === 'beard') {
      ctx.fillStyle = w.hairColor;
      ctx.beginPath();
      ctx.arc(0, -62 - bounce, 16, 0, Math.PI);
      ctx.fill();
    }
    // Zombie eyes: large pale eyeballs with small pupils
    ctx.fillStyle = '#F5F5F5';
    ctx.beginPath();
    ctx.arc(-5, -66 - bounce, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(5, -66 - bounce, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(-5, -66 - bounce, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(5, -66 - bounce, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // Zombie mouth: open with a few teeth
    ctx.fillStyle = '#2A2A2A';
    ctx.beginPath();
    ctx.ellipse(0, -59 - bounce, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Teeth
    ctx.strokeStyle = '#F5F5F5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-3, -63 - bounce);
    ctx.lineTo(-3, -55 - bounce);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -63 - bounce);
    ctx.lineTo(0, -55 - bounce);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3, -63 - bounce);
    ctx.lineTo(3, -55 - bounce);
    ctx.stroke();
    // Hair
    ctx.fillStyle = w.hairColor;
    const hy = -68 - bounce;
    switch (w.hairStyle) {
      case 'bald':
        ctx.beginPath();
        ctx.arc(-16, hy + 5, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(16, hy + 5, 3, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'spikey':
        ctx.beginPath();
        ctx.moveTo(-14, hy);
        ctx.lineTo(0, hy - 17);
        ctx.lineTo(14, hy);
        ctx.fill();
        break;
      case 'afro':
        ctx.beginPath();
        ctx.arc(0, hy - 5, 20, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'parted':
        ctx.beginPath();
        ctx.arc(0, hy, 16, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, hy - 5);
        ctx.lineTo(12, hy + 5);
        ctx.stroke();
        break;
      case 'long':
        ctx.beginPath();
        ctx.arc(0, hy, 16, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-18, hy, 36, 40);
        break;
      case 'ponytail':
        ctx.beginPath();
        ctx.arc(0, hy, 16, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(14, hy + 5, 5, 10, 0.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'bob':
        ctx.beginPath();
        ctx.arc(0, hy, 16, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-17, hy, 34, 20);
        break;
      case 'short':
      default:
        ctx.beginPath();
        ctx.arc(0, hy, 16, Math.PI, 0);
        ctx.fill();
        break;
    }
    // Name label
    ctx.font = 'bold 14px Segoe UI, Arial';
    const text = w.name.length > 20 ? w.name.substring(0, 18) + '...' : w.name;
    const tm = ctx.measureText(text);
    const tw = tm.width + 16;
    ctx.fillStyle = COLOURS.textBg;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -100 - bounce, tw, 20, 6);
    ctx.fill();
    ctx.fillStyle = COLOURS.text;
    ctx.textAlign = 'center';
    ctx.fillText(text, 0, -85 - bounce);
    ctx.restore();
  };

  // Draw an angel. Angels float upwards and then hover. A gentle bobbing
  // motion adds life. Names are displayed beneath each angel.
  const drawAngel = (ctx: CanvasRenderingContext2D, a: Angel) => {
    ctx.save();
    const bob = Math.sin(Date.now() / 500 + a.x) * 5;
    ctx.translate(a.x, a.y + bob);
    // Wings
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-14, -20, 12, 8, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(14, -20, 12, 8, 0.4, 0, Math.PI * 2);
    ctx.fill();
    // Robe
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(10, -10);
    ctx.lineTo(20, 20);
    ctx.lineTo(-20, 20);
    ctx.closePath();
    ctx.fill();
    // Head
    ctx.fillStyle = '#FFF8DC';
    ctx.beginPath();
    ctx.arc(0, -20, 8, 0, Math.PI * 2);
    ctx.fill();
    // Halo
    ctx.strokeStyle = 'rgba(255,255,200,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -30, 12, 0, Math.PI * 2);
    ctx.stroke();
    // Name
    ctx.font = 'bold 12px Segoe UI, Arial';
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    const display = a.name.length > 15 ? a.name.substring(0, 12) + '...' : a.name;
    ctx.fillText(display, 0, 40);
    ctx.restore();
  };

  // -------------------------------------------------------------------------
  // Main game loop. Updates world state and renders everything each frame.
  const gameLoop = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const container = containerRef.current;
    if (!canvas || !ctx || !container) {
      requestRef.current = requestAnimationFrame(gameLoop);
      return;
    }
    if (canvas.width !== container.clientWidth || canvas.height !== container.clientHeight) {
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
    }
    const W = canvas.width;
    const H = canvas.height;
    // Gradually fade blood overlay
    if (bloodOverlay > 0) setBloodOverlay((b) => Math.max(0, b - 0.02));
    // Compute world width: include walkers and angels to allow scrolling even
    // when only spirits remain.
    const worldW = Math.max(W, walkersRef.current.length * 100 + angelsRef.current.length * 100 + 800);
    // Camera movement based on input
    if (keysRef.current['ArrowRight'] || keysRef.current['KeyD']) cameraRef.current.targetX += 20;
    if (keysRef.current['ArrowLeft'] || keysRef.current['KeyA']) cameraRef.current.targetX -= 20;
    cameraRef.current.targetX = Math.max(0, Math.min(cameraRef.current.targetX, worldW - W));
    cameraRef.current.x += (cameraRef.current.targetX - cameraRef.current.x) * 0.1;
    const camX = cameraRef.current.x;
    // Screen shake decay
    if (shake > 0) setShake((s) => Math.max(0, s - 1));
    const shakeX = (Math.random() - 0.5) * shake;
    const shakeY = (Math.random() - 0.5) * shake;
    // Clear background
    ctx.save();
    ctx.translate(-camX + shakeX, shakeY);
    // Draw sky gradient and sun
    const grad = ctx.createLinearGradient(camX, 0, camX, H);
    grad.addColorStop(0, COLOURS.skyTop);
    grad.addColorStop(1, COLOURS.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(camX, 0, W, H);
    // Sun
    const sunX = camX + W * 0.8;
    const sunY = H * 0.15;
    ctx.fillStyle = '#FFD700';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 60, 0, Math.PI * 2);
    ctx.fill();
    // Ground level
    const groundY = H * 0.55;
    // Buildings (background)
    const startB = Math.floor(camX / 250) - 2;
    const endB = Math.floor((camX + W) / 250) + 2;
    for (let i = startB; i < endB; i++) {
      const bx = i * 250;
      const seed = Math.sin(i * 999);
      const bHeight = 300 + Math.abs(seed) * 400;
      const bColor = COLOURS.building[Math.abs(Math.floor(seed * 10)) % COLOURS.building.length];
      ctx.fillStyle = bColor;
      ctx.fillRect(bx, groundY - bHeight, 250, bHeight + 200);
      ctx.fillStyle = seed > 0.1 ? '#FDFD96' : '#222';
      for (let wy = groundY - bHeight + 30; wy < groundY; wy += 60) {
        if (Math.sin(wy * i) > -0.4) {
          ctx.fillRect(bx + 40, wy, 50, 40);
          ctx.fillRect(bx + 140, wy, 50, 40);
        }
      }
    }
    // Draw store showcase in centre
    {
      const storeHeight = 450;
      const sbX = camX + W / 2 - 125;
      ctx.fillStyle = 'rgba(230, 240, 255, 0.4)';
      ctx.fillRect(sbX, groundY - storeHeight, 250, storeHeight + 200);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 3;
      ctx.strokeRect(sbX, groundY - storeHeight, 250, storeHeight + 200);
      // Display panel inside
      const dispX = sbX + 25;
      const dispY = groundY - storeHeight + 80;
      const dispW = 200;
      const dispH = storeHeight - 160;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(dispX, dispY, dispW, dispH);
      // Draw inventory items
      const cols = 3;
      const rows = Math.max(1, Math.ceil(inventory.length / cols));
      const cellW = dispW / cols;
      const cellH = dispH / rows;
      inventory.forEach((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = dispX + col * cellW + cellW * 0.1;
        const y = dispY + row * cellH + cellH * 0.1;
        const w = cellW * 0.8;
        const h = cellH * 0.8;
        ctx.fillStyle = item.colour;
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.35, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    // Road
    ctx.fillStyle = COLOURS.road;
    ctx.fillRect(camX - 100, groundY, W + 200, H - groundY);
    ctx.fillStyle = '#FFD700';
    ctx.globalAlpha = 0.8;
    const dashStart = Math.floor(camX / 200) * 200;
    for (let dash = dashStart; dash < camX + W + 200; dash += 200) {
      ctx.fillRect(dash, groundY + 130, 100, 8);
    }
    ctx.globalAlpha = 1;
    // Cars
    carsRef.current.forEach((car) => {
      car.x += car.speed;
      if (car.x > camX + W + 500) {
        car.x = camX - 800 - Math.random() * 600;
        car.colour = `hsl(${Math.random() * 360}, 70%, 50%)`;
        car.speed = 4 + Math.random() * 6;
        car.headlights = Math.random() > 0.5;
      }
      if (car.x < camX - 1000) car.x = camX - 200;
      drawCar(ctx, car);
    });
    // Sidewalk
    const sidewalkTop = groundY + 160;
    ctx.fillStyle = COLOURS.sidewalk;
    ctx.fillRect(camX - 100, sidewalkTop, W + 200, H - sidewalkTop);
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const tileStart = Math.floor(camX / 100) * 100;
    for (let tile = tileStart; tile < camX + W + 100; tile += 100) {
      ctx.moveTo(tile, sidewalkTop);
      ctx.lineTo(tile, H);
    }
    ctx.stroke();
    // Walkers update and draw
    const walkTop = sidewalkTop + 10;
    const walkBottom = H - 20;
    walkersRef.current.forEach((w, i) => {
      // Randomly pick a new horizontal target
      if (Math.random() < 0.005) {
        const dir = Math.random() > 0.5 ? 1 : -1;
        w.targetX = w.x + dir * (300 + Math.random() * 900);
        w.state = 'walking';
      }
      if (w.state === 'walking') {
        const dx = w.targetX - w.x;
        if (Math.abs(dx) > 10) {
          w.vx += Math.sign(dx) * 0.1;
        } else {
          w.vx *= 0.8;
        }
      }
      // Initiate crossing
      if (!w.crossing && Math.random() < 0.002) {
        w.crossing = true;
        const mid = (walkTop + walkBottom) / 2;
        w.targetY = w.y < mid ? walkBottom : walkTop;
      }
      // Vertical acceleration for crossing
      if (w.crossing && w.targetY !== undefined) {
        const dy = w.targetY - w.y;
        w.vy += Math.sign(dy) * 0.1;
      } else {
        if (Math.random() < 0.02) w.vy += (Math.random() - 0.5) * 0.5;
      }
      // Limit speeds
      w.vx = Math.max(-2.5, Math.min(2.5, w.vx));
      w.vy = Math.max(-1, Math.min(1, w.vy));
      w.x += w.vx;
      w.y += w.vy;
      // Finish crossing when close
      if (w.crossing && w.targetY !== undefined && Math.abs(w.y - w.targetY) < 4) {
        w.y = w.targetY;
        w.vy = 0;
        w.crossing = false;
        w.targetY = undefined;
      }
      // Bounds
      if (w.x < 50) {
        w.x = 50;
        w.vx *= -1;
        w.targetX = w.x + 300;
      }
      if (w.x > worldW - 50) {
        w.x = worldW - 50;
        w.vx *= -1;
        w.targetX = w.x - 300;
      }
      if (!w.crossing) {
        if (w.y < walkTop) {
          w.y = walkTop;
          w.vy *= -1;
        }
        if (w.y > walkBottom) {
          w.y = walkBottom;
          w.vy *= -1;
        }
      }
      // Repulsion to avoid overlap
      for (let j = i + 1; j < walkersRef.current.length; j++) {
        const other = walkersRef.current[j];
        const dx = other.x - w.x;
        const dy = other.y - w.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < 2500) {
          const angle = Math.atan2(dy, dx);
          const force = 0.05;
          w.vx -= Math.cos(angle) * force;
          w.vy -= Math.sin(angle) * force;
          other.vx += Math.cos(angle) * force;
          other.vy += Math.sin(angle) * force;
        }
      }
      if (Math.abs(w.vx) > 0.05 || Math.abs(w.vy) > 0.05) {
        w.walkingFrame += 0.3;
      }
      // Draw if near camera
      if (w.x > camX - 150 && w.x < camX + W + 150) {
        drawWalkerFront(ctx, w);
      }
    });
    // Update and draw angels
    angelsRef.current.forEach((a) => {
      if (a.state === 'rising') {
        a.y += a.vy;
        if (a.y < H * 0.2) {
          a.state = 'hovering';
          a.vy = 0;
        }
      }
      if (a.state === 'hovering') {
        // no movement; bobbing is handled in draw function
      }
      drawAngel(ctx, a);
    });
    // Update particles
    particlesRef.current.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.5;
      p.life -= 0.015;
      p.rotation += p.rotSpeed;
      if (p.y > H - 10) {
        p.y = H - 10;
        p.vy *= -0.5;
        p.vx *= 0.8;
      }
      if (p.life > 0 && p.x > camX - 100 && p.x < camX + W + 100) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(p.scale, p.scale);
        if (p.type === 'bone') {
          ctx.fillStyle = '#EEEEEE';
          ctx.beginPath();
          ctx.moveTo(-6, -2);
          ctx.lineTo(6, -2);
          ctx.lineTo(6, 2);
          ctx.lineTo(-6, 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(-7, -3, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(-7, 3, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(7, -3, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(7, 3, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.type === 'smoke') {
          ctx.fillStyle = `rgba(100,100,100,${p.life * 0.5})`;
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.type === 'light') {
          ctx.fillStyle = `rgba(255,255,255,${p.life})`;
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(180, 0, 0, ${p.life})`;
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    });
    // Remove dead particles
    particlesRef.current = particlesRef.current.filter((p) => p.life > 0);
    ctx.restore();
    // Blood overlay
    if (bloodOverlay > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(200,0,0,${bloodOverlay * 0.5})`;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(150,0,0,${bloodOverlay})`;
      ctx.beginPath();
      ctx.arc(W * 0.2, H * 0.3, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W * 0.8, H * 0.6, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.5, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Queue next frame
    requestRef.current = requestAnimationFrame(gameLoop);
  };

  // -------------------------------------------------------------------------
  // JSX UI Components

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full font-sans text-white overflow-hidden"
    >
      {/* Canvas for game rendering */}
      <canvas
        ref={canvasRef}
        className={`w-full h-full block touch-none ${
          mode === 'aim' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
        onMouseMove={handleMouseMove}
        onClick={handleCanvasClick}
      />
      {/* UI overlay */}
      <div className="absolute top-0 left-0 w-full p-4 z-20 pointer-events-none flex justify-between items-start">
        <div className="flex flex-col gap-2 pointer-events-auto">
          {/* Inhabitants counter */}
          <div className="bg-black/70 backdrop-blur-md p-3 rounded-xl border border-white/10 shadow-xl flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Users size={20} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-bold uppercase">HABITANTES</p>
              <p className="text-xl font-bold font-mono">{count}</p>
            </div>
          </div>
          {/* Money counter */}
          <div className="bg-black/70 backdrop-blur-md p-3 rounded-xl border border-white/10 shadow-xl flex items-center gap-3">
            <div className="bg-green-600 p-2 rounded-lg">
              <DollarSign size={20} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-bold uppercase">DINHEIRO</p>
              <p className="text-xl font-bold font-mono">{money}</p>
            </div>
          </div>
          {/* Medals counter */}
          <div className="bg-black/70 backdrop-blur-md p-3 rounded-xl border border-white/10 shadow-xl flex items-center gap-3">
            <div className="bg-yellow-600 p-2 rounded-lg">
              <Medal size={20} />
            </div>
            <div>
              <p className="text-xs text-gray-400 font-bold uppercase">MEDALHAS</p>
              <p className="text-xl font-bold font-mono">{medals}</p>
            </div>
          </div>
          {count > 0 && (
            <div className="bg-black/50 p-2 rounded-lg text-xs text-center border border-white/5 animate-pulse flex items-center gap-2 justify-center">
              <ArrowLeftRight size={14} /> Setas ou Mouse para explorar a rua infinita
            </div>
          )}
        </div>
        {/* Right-side controls */}
        <div className="flex flex-wrap justify-end gap-2 pointer-events-auto max-w-2xl">
          {/* File upload button */}
          <label className="cursor-pointer bg-green-600 hover:bg-green-500 text-white px-4 py-3 rounded-lg font-bold flex items-center gap-2 shadow-lg active:scale-95 transition-all">
            <input type="file" multiple accept=".pdf" className="hidden" onChange={handleFileUpload} />
            <Upload size={18} /> <span className="hidden sm:inline">Add PDFs</span>
          </label>
          {/* Aim toggle */}
          <button
            onClick={() => setMode((m) => (m === 'view' ? 'aim' : 'view'))}
            className={`px-4 py-3 rounded-lg font-bold flex items-center gap-2 transition-all shadow-lg active:scale-95 ${
              mode === 'aim' ? 'bg-red-600 ring-2 ring-white animate-pulse' : 'bg-slate-700 hover:bg-slate-600'
            }`}
          >
            <Crosshair size={18} /> <span>{mode === 'aim' ? 'MIRAR' : 'Bazuca'}</span>
          </button>
          <div className="h-full w-px bg-white/20 mx-1"></div>
          {/* JSON download */}
          <button
            onClick={downloadJSON}
            className="bg-blue-600 hover:bg-blue-500 p-3 rounded-lg"
            title="Baixar JSON"
          >
            <Download size={18} />
          </button>
          {/* JSON upload */}
          <label
            className="cursor-pointer bg-blue-800 hover:bg-blue-700 p-3 rounded-lg flex items-center justify-center transition-colors"
            title="Carregar JSON"
          >
            <input type="file" accept=".json" className="hidden" onChange={handleJsonUpload} />
            <FileUp size={18} />
          </label>
          {/* Reset */}
          <button
            onClick={clearAll}
            className="bg-red-900/80 hover:bg-red-700 p-3 rounded-lg"
            title="Reset"
          >
            <Trash2 size={18} />
          </button>
          {/* Store toggle */}
          <button
            onClick={() => setStoreOpen((o) => !o)}
            className="bg-purple-600 hover:bg-purple-500 p-3 rounded-lg"
            title="Loja"
          >
            <ShoppingBag size={18} />
          </button>
        </div>
      </div>
      {/* Empty city prompt */}
      {count === 0 && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none z-0 opacity-60">
          <div className="bg-black/40 p-8 rounded-3xl backdrop-blur-sm border border-white/10">
            <AlertCircle size={64} className="mx-auto mb-4 text-blue-300" />
            <h1 className="text-3xl font-bold mb-2">Rua Vazia</h1>
            <p className="text-gray-300">Faça upload de arquivos PDF para popular.</p>
          </div>
        </div>
      )}
      {/* Shop overlay */}
      {storeOpen && (
        <div className="absolute inset-0 bg-black/70 backdrop-blur-md z-30 flex flex-col items-center justify-center p-4">
          <div className="bg-slate-800 p-6 rounded-2xl w-full max-w-md border border-white/10 shadow-2xl relative">
            <h2 className="text-xl font-bold mb-4 text-center">Loja de Luxo (Dinheiro: {money})</h2>
            {/* Store items */}
            <div className="flex flex-col gap-3 max-h-60 overflow-y-auto mb-4">
              {storeItems.length === 0 && <p className="text-center text-gray-400">Nada à venda hoje.</p>}
              {storeItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between bg-slate-700 rounded-lg p-3">
                  <div className="flex items-center gap-3">
                    {/* Icon representing the item */}
                    <item.icon size={24} color={item.colour} />
                    <span>{item.name}</span>
                  </div>
                  <button
                    disabled={money < item.price}
                    onClick={() => handlePurchase(item)}
                    className={`px-3 py-1 rounded-md text-sm font-bold ${
                      money < item.price ? 'bg-gray-500 cursor-not-allowed' : 'bg-green-600 hover:bg-green-500'
                    }`}
                  >
                    Comprar ({item.price})
                  </button>
                </div>
              ))}
            </div>
            {/* Inventory list */}
            <h3 className="text-lg font-bold mb-2">Inventário</h3>
            <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
              {inventory.length === 0 && <p className="text-gray-500">Nenhum item comprado.</p>}
              {inventory.map((it, idx) => (
                <div key={idx} className="flex items-center gap-2 bg-slate-700 p-2 rounded-md text-sm">
                  {/* Icon for item */}
                  <it.icon size={16} color={it.colour} />
                  <span>{it.name}</span>
                </div>
              ))}
            </div>
            {/* Close button */}
            <button
              onClick={() => setStoreOpen(false)}
              className="absolute top-2 right-2 text-gray-300 hover:text-white"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}