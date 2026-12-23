/** The board's themes, in clockwise order from the top. */
// the room sits among the values it protects, per the 2026-12-23 daily note; run, explore and live across from them
export const groups = ["build", "plan", "rest", "rooms", "archive", "listen", "live", "explore", "run"] as const
export type Group = (typeof groups)[number]

/** What each theme is called on the paper, and a line under it in Isaac's words where he gave one. */
export const themes: Record<Group, { label: string; note?: string }> = {
  build: { label: "build", note: "print farms, and robot arms and cameras that agents can run" },
  plan: { label: "school", note: "back to the cs and math double major, after 8 months at an sf startup. i miss it" },
  archive: { label: "hoard", note: "images, writing, video, recordings of me" },
  rooms: { label: "room", note: "maximalism; a room that protects rest, physical media, hoarding, building and school; keep your world clean" },
  rest: { label: "rest", note: "sleep at 10pm, wake at 5am" },
  listen: { label: "physical media", note: "cds, records, record players" },
  live: { label: "live" },
  explore: { label: "explore", note: "new things, new places, unique friends beyond high school, cool things" },
  run: { label: "run", note: "a marathon in january, then a lot, for life" },
}

/** Pins from the private Pinterest board "2027 vision board", newest first. */
export type Pin = { id: string; group: Group; img: string; alt: string }

export const pins: Pin[] = [
  { id: "803118546098774554", group: "explore", img: "4b0482cc596329708b9d903a24a7c043", alt: "friends around a wooden table with cards" },
  { id: "803118546098774553", group: "explore", img: "14e78284318543f286b4ac2ba7935a6b", alt: "three friends who cook in a kitchen with a checkerboard floor" },
  { id: "803118546098774552", group: "explore", img: "75ac4b99e5e1cb667ece47d591f93b58", alt: "friends around a table full of food" },
  { id: "803118546098774549", group: "explore", img: "f741c63646da608da97b111ebd23b24b", alt: "friends on couches in a living room" },
  { id: "803118546098774548", group: "explore", img: "bab434455cd99bf2b7e104429fc44538", alt: "a group of friends by the water, rocks behind them" },
  { id: "803118546098773421", group: "rest", img: "1d882e9a004b2554c4743ed5d67c6b43", alt: "an illustration of a phone on a bed with blue sheets" },
  { id: "803118546098773419", group: "rest", img: "2b9ef3015a475a7b66ff1cfb8fe656cc", alt: "a cartoon figure asleep with his head on the pillow" },
  { id: "803118546098773418", group: "rest", img: "461183a935ff752b64b9ca049b1ed3a4", alt: "someone in bed under a blanket beside a full bookshelf" },
  { id: "803118546098773413", group: "live", img: "88050624b63981815a026ba55cc2438f", alt: "friends at a table with drinks" },
  { id: "803118546098773384", group: "live", img: "a0bcbe62ab244c9749cd65498892dd03", alt: "soup that pours from a pot into a white bowl" },
  { id: "803118546098773383", group: "live", img: "4ec0056bdc337067473391a1477b7296", alt: "a chart of espresso drinks drawn in cups and saucers" },
  { id: "803118546098773359", group: "rooms", img: "5607dff0411c9bd188b8f42f3ca21bc7", alt: "El Péndulo, a bookstore in Mexico City, from above" },
  { id: "803118546098773291", group: "plan", img: "ed2614569a085f2f623168fb310e9ed1", alt: "a man at a whiteboard covered in writing" },
  { id: "803118546098773289", group: "plan", img: "2034af11f2668cac143d52d18aa3f982", alt: "a woman with a laptop at a whiteboard covered in writing" },
  { id: "803118546098773286", group: "plan", img: "1459e1cbd68e4f392fa3be3d52646d95", alt: "an open book on a desk in front of a chalkboard of math" },
  { id: "803118546098773197", group: "archive", img: "40eee20612e343cfdcb38ee97a1f5683", alt: "visitors in front of Evan Roth's wall of images, a digital self-portrait" },
  { id: "803118546098773190", group: "archive", img: "ce92b2ec177e5c93ba7a1feeb9a3c57d", alt: "a room with colored pictures on every wall and the ceiling" },
  { id: "803118546098773182", group: "archive", img: "3a20cae6f08290245ed715bd8a1c0966", alt: "a man in front of a wall covered with pictures" },
  { id: "803118546098773115", group: "plan", img: "33a4c73b3a72d4939bd3de202c1a1b97", alt: "George Kempster's 2026 calendars in several colors" },
  { id: "803118546098773114", group: "plan", img: "0f315afd1234d795dab5db6dd802986b", alt: "a Stendig wall calendar above a cat and a laptop" },
  { id: "803118546098773105", group: "plan", img: "712745e11de67a4719ea0cdc98ab3a49", alt: "a laptop on a desk covered in notes, next to a whiteboard" },
  { id: "803118546098773104", group: "plan", img: "b00ec0377e6ab63d3de4e2f18e0e627a", alt: "students at their desks, seen from above" },
  { id: "803118546098773101", group: "plan", img: "272aae83f0f670342552b8fdffd77534", alt: "writing in a notebook on a train, looking out the window" },
  { id: "803118546098773073", group: "archive", img: "26d94bbbc51f2646cf15185b930ca7f9", alt: "a laptop screen full of photo thumbnails, captioned 'What is the modern disease…'" },
  { id: "803118546098773064", group: "listen", img: "23d8838b1d99c5f4e1bc03eecb8687d5", alt: "a drawing of a woman with blue hair and a guitar in front of paint splatters" },
  { id: "803118546098773060", group: "rooms", img: "e556960f4d36a2f58528a18de96f3b10", alt: "a man in the doorway of a bookstore among stacks of books" },
  { id: "803118546098773048", group: "live", img: "d918a40e1a2964ffdca7af699938898f", alt: "friends around a dinner table" },
  { id: "803118546098773036", group: "listen", img: "44fa9f2a07aa2be95930a979128bb8b6", alt: "a record player on a table with CDs" },
  { id: "803118546098773030", group: "listen", img: "0e149fef8a88b5a7837b786a4061b029", alt: "a record player on a shelf in front of pictures and CDs" },
  { id: "803118546098773024", group: "rooms", img: "e459dc3ee29e6dd4d9c799054bb5bd75", alt: "books and audio equipment on shelves above a bed" },
  { id: "803118546098773014", group: "explore", img: "1698fe5a7b1ee04f33460b309ece81a4", alt: "a balcony with red railings above city buildings" },
  { id: "803118546098773013", group: "live", img: "84a9042146cee3af3bed30926a26048b", alt: "a man in a tuxedo holding an Oscar and pointing at the camera" },
  { id: "803118546098773012", group: "build", img: "615c6a2fb2e9acef34cd5941e254c14b", alt: "a laptop on a desk covered in code and wires" },
  { id: "803118546098773010", group: "live", img: "b8010034b15b65fd0ded52b66873e426", alt: "cooking on a stove among other foods and condiments" },
  { id: "803118546098773004", group: "live", img: "270a82587f26ddfc1f5afa66df449ae8", alt: "pouring coffee in front of an espresso machine" },
  { id: "803118546098772998", group: "explore", img: "e16d5205d8e7873cf07c9e83b160daf0", alt: "a person standing on a car at sunset under power lines" },
  { id: "803118546098772933", group: "run", img: "64f63c364dfe9c8e8e4c198e96fdfec0", alt: "Superfeet Run Cushion insoles" },
  { id: "803118546098772917", group: "run", img: "6e070a3a395bd711654157549acf1019", alt: "a man running by the ocean at sunset, palm trees behind him" },
  { id: "803118546098772915", group: "run", img: "c525122d9c629bdd6762ccfe9cccda1c", alt: "a woman running down a street at sunset" },
  { id: "803118546098772910", group: "run", img: "2f25c20d1d679b10660a441e6c3de842", alt: "a large group riding bikes down a city street" },
  { id: "803118546098772901", group: "rooms", img: "920d05f393cec55572d6b27c1f51ebc6", alt: "a room filled with books next to a window, captioned 'u can do it'" },
  { id: "803118546098772886", group: "build", img: "69b8d779182ff123475328679204a98d", alt: "a NASA server rack on a wooden table" },
  { id: "803118546098772884", group: "build", img: "415d95d2b56fc66f4cfa257a8a5c6e9d", alt: "a purple 3D-printed homelab cluster" },
  { id: "803118546098772866", group: "build", img: "02154f842f43b9ea3321732a92c3bdc3", alt: "a robot arm on a table among wires and electronics" },
  { id: "803118546098772705", group: "rooms", img: "5f66eaaec7648bf34e38721dab6862ff", alt: "a workshop desk under a wall of pinned pictures" },
  { id: "803118546098772691", group: "listen", img: "690068daf197b3d7b34bcce67373cbc2", alt: "a room of records, books and electronics" },
]

export const srcOf = (img: string) => `https://i.pinimg.com/736x/${img.slice(0, 2)}/${img.slice(2, 4)}/${img.slice(4, 6)}/${img}.jpg`
