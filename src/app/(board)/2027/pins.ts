/** Pins from the private Pinterest board "2027 vision board", newest first. */
export const pins = [
  { id: "803118546098772933", img: "64f63c364dfe9c8e8e4c198e96fdfec0", alt: "Superfeet Run Cushion insoles" },
  { id: "803118546098772917", img: "6e070a3a395bd711654157549acf1019", alt: "a man running by the ocean at sunset, palm trees behind him" },
  { id: "803118546098772915", img: "c525122d9c629bdd6762ccfe9cccda1c", alt: "a woman running down a street at sunset" },
  { id: "803118546098772910", img: "2f25c20d1d679b10660a441e6c3de842", alt: "a large group riding bikes down a city street" },
  { id: "803118546098772901", img: "920d05f393cec55572d6b27c1f51ebc6", alt: "a room filled with books next to a window, captioned 'u can do it'" },
  { id: "803118546098772886", img: "69b8d779182ff123475328679204a98d", alt: "a NASA server rack on a wooden table" },
  { id: "803118546098772884", img: "415d95d2b56fc66f4cfa257a8a5c6e9d", alt: "a purple 3D-printed homelab cluster" },
  { id: "803118546098772866", img: "02154f842f43b9ea3321732a92c3bdc3", alt: "a robot arm on a table among wires and electronics" },
  { id: "803118546098772705", img: "5f66eaaec7648bf34e38721dab6862ff", alt: "a workshop desk under a wall of pinned pictures" },
  { id: "803118546098772691", img: "690068daf197b3d7b34bcce67373cbc2", alt: "a room of records, books and electronics" },
]

export const srcOf = (img: string) => `https://i.pinimg.com/736x/${img.slice(0, 2)}/${img.slice(2, 4)}/${img.slice(4, 6)}/${img}.jpg`
