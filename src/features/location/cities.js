// Built-in live streams. Users can add their own through custom locations.
export const CITIES = {
  // Urban Night
  shibuya: { name: 'Tokyo (Shibuya)', id: 'dfVK7ld38Ys', category: 'Urban Night' },
  tokyo_trains: { name: 'Tokyo (Shinjuku Trains)', id: 'GLQhbRGv5qU', category: 'Urban Night' },
  tokyo_bay: { name: 'Tokyo (Rainbow Bridge)', id: 'kGG1CaeQ9oM', category: 'Urban Night' },
  shinjuku: { name: 'Tokyo (Shinjuku)', id: 'DjdUEyjx8GM', category: 'Urban Night' },
  osaka: { name: 'Osaka (Dotonbori)', id: 'r0WRQ_vWVis', category: 'Urban Night' },
  nyc_times: { name: 'NYC (Times Sq)', id: 'ZxCeWQ3Lcig', category: 'Urban Night' },
  nyc_street: { name: 'NYC (Streets & Skyline)', id: 'VGnFLdQW39A', category: 'Urban Night' },
  seoul_hongdae: { name: 'Seoul (Hongdae)', id: 'XoSWz6DyN-8', category: 'Urban Night' },
  seoul_hangang: { name: 'Seoul (Hangang)', id: 'RVvYQghFCXk', category: 'Urban Night' },
  hongkong: { name: 'Hong Kong (The Peak)', id: '9XTwQdsWyZY', category: 'Urban Night' },

  // Urban Day
  atlantic_city: { name: 'Atlantic City (Boardwalk)', id: 'xtd0FFERLUo', category: 'Urban Day' },
  key_west: { name: 'Key West (Duval Street)', id: 'lcVm-Izrpa0', category: 'Urban Day' },
  seoul_palace: { name: 'Seoul (Gyeongbokgung Palace)', id: 'IcTMxC_k57A', category: 'Urban Day' },
  paris: { name: 'Paris (Sacré-Cœur)', id: 'bnp-e484Ksc', category: 'Urban Day' },
  london: { name: 'London (Abbey Rd)', id: 'zMCea32gpmg', category: 'Urban Day' },
  venice: { name: 'Venice (Grand Canal)', id: 'r8N6IsoIkTk', category: 'Urban Day' },
  prague: { name: 'Prague', id: 'kvYMIaXclIE', category: 'Urban Day' },
  amsterdam: { name: 'Amsterdam (Dam Square)', id: 'Gd9d4q6WvUY', category: 'Urban Day' },
  jackson: { name: 'Jackson Hole', id: 'JVknJ-Ui8xQ', category: 'Urban Day' },
  corfu: { name: 'Corfu (Arillas)', id: 'CcnlJI_UXyM', category: 'Urban Day' },

  // Nature
  samui_lamai: { name: 'Koh Samui (Lamai Beach)', id: '3N3ZwIB_X4Y', category: 'Nature' },
  samui_crystal: { name: 'Koh Samui (Crystal Bay)', id: 'Fw9hgttWzIg', category: 'Nature' },
  deerfield_beach: { name: 'Florida (Deerfield Beach)', id: 'rdeoEeJ00xA', category: 'Nature' },
  miami_reef: { name: 'Miami (Coral City Reef)', id: '7i8ARjIeM2k', category: 'Nature' },
  deerfield_garden: { name: 'Florida (Arboretum)', id: 'ngMbVpBhpe4', category: 'Nature' },
  fairbanks: { name: 'Alaska (Fairbanks Sky)', id: 'O52zDyxg5QI', category: 'Nature' },
  namibia: { name: 'Namibia (Desert)', id: 'ydYDqZQpim8', category: 'Nature' },
  kenya: { name: 'Kenya (Safari)', id: 'XsOU8JnEpNM', category: 'Nature' },
  monterey: { name: 'Jellyfish', id: 'eQ_foBERmzA', category: 'Nature' },
  maldives: { name: 'Maldives', id: '_BMi3usEwi8', category: 'Nature' },
  aurora: { name: 'Northern Lights (Lyngen)', id: 'cWP9YtkMSVI', category: 'Nature' },

  // Focus / Vibe
  iss: { name: 'Space (ISS)', id: '1NnJYU17ulc', category: 'Focus' },
  lofi: { name: 'Lofi Girl', id: 'rFZHOHl-L8A', category: 'Focus' },
  synthwave: { name: 'Synthwave Radio', id: '4xDzrJKXOOY', category: 'Focus' },
  train: { name: 'Norway Train', id: 'h-DHomUxU80', category: 'Focus' },
};

export const DEFAULT_CITY = 'seoul_hangang';
