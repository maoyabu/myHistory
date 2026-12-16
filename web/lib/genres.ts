// Genre ("大カテゴリー") definitions. Keys must match `WorldEventGenre.builtIn` in the app (Models.swift).

export const GENRES = [
  { key: "top", name: "トップニュース", colorHex: "#E53935", hint: "その年を代表する最大級のニュース" },
  { key: "politics_economy", name: "政治・経済", colorHex: "#3949AB", hint: "選挙、政権、法律、条約、景気、株価、通貨、企業" },
  { key: "conflict", name: "紛争・戦争", colorHex: "#6D4C41", hint: "戦争、内戦、テロ、軍事衝突、和平" },
  { key: "incident", name: "事件", colorHex: "#546E7A", hint: "社会的に大きく報じられた事件・事故・災害" },
  { key: "sports", name: "スポーツ", colorHex: "#43A047", hint: "五輪、W杯、主要大会の結果、記録、名選手" },
  { key: "literature", name: "文化・文学・小説", colorHex: "#8E24AA", hint: "ベストセラー、文学賞、話題の小説・作家" },
  { key: "movie", name: "文化・映画", colorHex: "#D81B60", hint: "ヒット映画、映画賞、話題作の公開" },
  { key: "music_western", name: "文化・洋楽", colorHex: "#F4511E", hint: "海外のヒット曲、アーティスト、来日公演、音楽賞" },
  { key: "music_japanese", name: "文化・邦楽", colorHex: "#FB8C00", hint: "国内のヒット曲、歌手・バンド、紅白、レコード大賞" },
  { key: "entertainment", name: "文化・芸能", colorHex: "#EC407A", hint: "テレビ番組、流行語、芸能人の話題、ブーム" },
  { key: "science_tech", name: "科学技術・テクノロジー", colorHex: "#1E88E5", hint: "宇宙開発、コンピュータ、インターネット、医療技術" },
  { key: "invention", name: "発明・発見", colorHex: "#00ACC1", hint: "新しい発明、科学的発見、ノーベル賞級の成果" },
  { key: "new_product", name: "新製品", colorHex: "#00897B", hint: "話題になった新商品・家電・ガジェット・サービスの発売" },
  { key: "car", name: "車", colorHex: "#5E35B1", hint: "名車の発売、自動車業界の出来事、モータースポーツ" },
  { key: "infrastructure", name: "インフラ", colorHex: "#757575", hint: "鉄道・道路・空港・橋・ダム・通信網の開業や整備" },
  { key: "human_first", name: "人類初", colorHex: "#FDD835", hint: "人類史上初めて達成されたこと" },
] as const;

export type GenreKey = (typeof GENRES)[number]["key"];

export const GENRE_KEYS = GENRES.map((g) => g.key) as GenreKey[];

export function isGenreKey(value: string): value is GenreKey {
  return (GENRE_KEYS as string[]).includes(value);
}

export function genreName(key: string): string {
  return GENRES.find((g) => g.key === key)?.name ?? key;
}

export const SCOPES = [
  { key: "domestic", name: "国内" },
  { key: "international", name: "海外" },
] as const;

export type ScopeKey = (typeof SCOPES)[number]["key"];

export function isScopeKey(value: string): value is ScopeKey {
  return value === "domestic" || value === "international";
}

export function scopeName(key: string): string {
  return SCOPES.find((s) => s.key === key)?.name ?? key;
}

export const STATUSES = [
  { key: "draft", name: "下書き（未確認）" },
  { key: "published", name: "公開" },
  { key: "hidden", name: "非公開" },
] as const;

export type StatusKey = (typeof STATUSES)[number]["key"];

export function isStatusKey(value: string): value is StatusKey {
  return value === "draft" || value === "published" || value === "hidden";
}
