// Every piece a player can pick. Ids are stored in games, so never rename or remove one.

/** All dark enough for white text. */
const COLORS = {
  green: '#1b7a43',
  olive: '#4d6b12',
  teal: '#0b7285',
  blue: '#1766b5',
  violet: '#6a3fb0',
  plum: '#a02c6d',
  pink: '#cb2a5f',
  crimson: '#9c1f2e',
  ember: '#c23a1e',
  amber: '#8a5a00',
  brown: '#7a4524',
  slate: '#4a5568',
};

export interface PieceInfo {
  emoji: string;
  label: string;
  color: string;
}

// Emoji from 2020 or earlier only, so older phones can draw them all.
const LISTS = {
  Animals: `
    turtle 🐢 green, fox 🦊 ember, bee 🐝 amber, flamingo 🦩 pink, panda 🐼 slate, tiger 🐯 amber,
    frog 🐸 olive, unicorn 🦄 violet, koala 🐨 slate, lion 🦁 brown, pig 🐷 pink, penguin 🐧 blue,
    owl 🦉 brown, hedgehog 🦔 brown, sloth 🦥 olive, parrot 🦜 green, elephant 🐘 slate, giraffe 🦒 amber,
    monkey 🐵 brown, rabbit 🐰 plum, cat 🐱 amber, dog 🐶 brown, bat 🦇 violet, ladybird 🐞 crimson`,
  Water: `
    octopus 🐙 plum, whale 🐳 blue, dolphin 🐬 teal, shark 🦈 slate, crab 🦀 crimson, lobster 🦞 ember,
    puffer 🐡 amber, clownfish 🐠 blue, squid 🦑 pink, otter 🦦 brown, crocodile 🐊 green, swan 🦢 teal,
    duck 🦆 green, shell 🐚 plum, wave 🌊 blue, sailboat ⛵ teal, anchor ⚓ slate, canoe 🛶 brown,
    snowman ⛄ blue, ice 🧊 teal, umbrella ☔ violet, fountain ⛲ teal, island 🏝️ olive, surfer 🏄 blue`,
  Food: `
    pizza 🍕 ember, burger 🍔 brown, taco 🌮 amber, sushi 🍣 crimson, ramen 🍜 ember, donut 🍩 pink,
    cupcake 🧁 plum, ice-cream 🍦 brown, cookie 🍪 brown, popcorn 🍿 crimson, pretzel 🥨 brown, croissant 🥐 amber,
    avocado 🥑 olive, pineapple 🍍 amber, watermelon 🍉 green, strawberry 🍓 crimson, cherries 🍒 pink, banana 🍌 olive,
    mango 🥭 ember, chilli 🌶️ green, egg 🍳 slate, cheese 🧀 amber, tea 🍵 green, coconut 🥥 teal`,
  Travel: `
    rocket 🚀 violet, ufo 🛸 green, helicopter 🚁 teal, plane ✈️ blue, balloon 🎈 crimson, train 🚂 slate,
    racing-car 🏎️ crimson, taxi 🚕 amber, tractor 🚜 olive, bus 🚌 ember, fire-engine 🚒 crimson, scooter 🛵 teal,
    bicycle 🚲 green, skateboard 🛹 violet, rickshaw 🛺 green, truck 🚚 blue, tent ⛺ olive, castle 🏰 slate,
    volcano 🌋 ember, ferris-wheel 🎡 plum, tower 🗼 crimson, camel 🐫 brown, compass 🧭 brown, suitcase 🧳 plum`,
  Fun: `
    guitar 🎸 brown, drum 🥁 crimson, trumpet 🎺 amber, violin 🎻 brown, saxophone 🎷 violet, microphone 🎤 slate,
    dice 🎲 crimson, puzzle 🧩 green, joystick 🕹️ slate, dartboard 🎯 crimson, bowling 🎳 blue, football ⚽ green,
    basketball 🏀 ember, tennis 🎾 olive, kite 🪁 teal, yo-yo 🪀 pink, teddy 🧸 brown, trophy 🏆 amber,
    crown 👑 violet, gem 💎 blue, magic-wand 🪄 plum, paint 🎨 brown, camera 📷 slate, party 🎉 violet`,
  Oddballs: `
    mushroom 🍄 crimson, cactus 🌵 olive, ghost 👻 violet, alien 👽 green, robot 🤖 slate, dragon 🐲 green,
    dinosaur 🦖 olive, wizard 🧙 violet, ninja 🥷 slate, vampire 🧛 crimson, zombie 🧟 olive, mermaid 🧜 teal,
    genie 🧞 blue, pumpkin 🎃 ember, clown 🤡 pink, cowboy 🤠 brown, poop 💩 brown, brain 🧠 plum,
    skull 💀 slate, moai 🗿 slate, lightning ⚡ amber, fire 🔥 ember, rainbow 🌈 blue, sunflower 🌻 amber`,
};

export type PieceGroup = keyof typeof LISTS;
/** A piece id, such as 'fox'. */
export type Piece = string;

export const PIECES: Record<Piece, PieceInfo> = {};
export const PIECE_GROUPS = Object.fromEntries(
  Object.entries(LISTS).map(([group, list]) => [
    group,
    list.split(',').map((entry) => {
      const [id, emoji, color] = entry.trim().split(/\s+/);
      const words = id.replaceAll('-', ' ');
      PIECES[id] = { emoji, label: words[0].toUpperCase() + words.slice(1), color: COLORS[color as keyof typeof COLORS] };
      return id;
    }),
  ]),
) as Record<PieceGroup, Piece[]>;
