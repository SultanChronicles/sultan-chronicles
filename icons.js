const ATTRS = 'xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none" stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  // Walled medieval capital: flanking red-roofed towers, central domed keep, crenellated ivory curtain wall, arched gate & gold pennants.
  city: `<svg ${ATTRS} role="img" aria-label="City">
  <!-- Ground shadow & subtle parchment halo for readability over green terrain -->
  <ellipse cx="20" cy="33.2" rx="16.2" ry="4.6" fill="#181b0c" fill-opacity="0.42"/>
  <path d="M5 31.5 L5 24 L7.5 23 L7.5 17.5 L6.2 17 L10.2 9.5 L13.8 16.5 L15.5 15 L15.5 11.5 L19.3 5 L20 2.5 L20.7 5 L24.5 11.5 L24.5 15 L26.2 16.5 L29.8 9.5 L33.8 17 L32.5 17.5 L32.5 23 L35 24 L35 31.5 Q20 36.2 5 31.5 Z" fill="#f7eed8" stroke="#f7eed8" stroke-width="2.1" stroke-opacity="0.45"/>

  <!-- Outer background curtain turrets & gables -->
  <path d="M13 24 L13 18.5 L16 16 L19 18.5 L19 24 Z" fill="#e6d4ad" stroke="#24170e" stroke-width="1.2"/>
  <path d="M16 16 L19 18.5 L19 24 L16 24 Z" fill="#ceb482"/>
  <path d="M12.2 19 L16 15.2 L19.8 19 Z" fill="#b63b2a" stroke="#24170e" stroke-width="1.1"/>
  <path d="M21 24 L21 18.5 L24 16 L27 18.5 L27 24 Z" fill="#e6d4ad" stroke="#24170e" stroke-width="1.2"/>
  <path d="M24 16 L27 18.5 L27 24 L24 24 Z" fill="#c7ab76"/>
  <path d="M20.2 19 L24 15.2 L27.8 19 Z" fill="#9c2e20" stroke="#24170e" stroke-width="1.1"/>

  <!-- Central citadel tower & ribbed dome -->
  <rect x="15.2" y="13.2" width="9.6" height="12.8" fill="#f2e5c6" stroke="#24170e" stroke-width="1.25"/>
  <rect x="20" y="13.2" width="4.8" height="12.8" fill="#d3bb8c"/>
  <path d="M15.2 14 L24.8 14" stroke="#d9a83a" stroke-width="1.1"/>
  <!-- Dome base drum -->
  <rect x="16.4" y="11.2" width="7.2" height="2.2" fill="#e8d6ae" stroke="#24170e" stroke-width="1"/>
  <line x1="18.2" y1="11.4" x2="18.2" y2="13.2" stroke="#24170e" stroke-width="0.65"/>
  <line x1="20" y1="11.4" x2="20" y2="13.2" stroke="#24170e" stroke-width="0.65"/>
  <line x1="21.8" y1="11.4" x2="21.8" y2="13.2" stroke="#24170e" stroke-width="0.65"/>
  <!-- Red & gold ribbed cupola dome -->
  <path d="M15.6 11.4 C15.6 6.8 18.2 5.4 20 4.8 C21.8 5.4 24.4 6.8 24.4 11.4 Z" fill="#b93e2d" stroke="#24170e" stroke-width="1.2"/>
  <path d="M20 4.8 C21.8 5.4 24.4 6.8 24.4 11.4 L20 11.4 Z" fill="#892519"/>
  <path d="M17.2 11.1 C17.3 8.1 18.4 6.4 19.3 5.5" stroke="#e4725a" stroke-width="1"/>
  <path d="M20 4.9 L20 11.2" stroke="#e5b84b" stroke-width="0.9"/>
  <path d="M15.4 11.4 L24.6 11.4" stroke="#dfb043" stroke-width="1.2"/>
  <!-- Gold finial spire & fluttering pennant -->
  <line x1="20" y1="4.8" x2="20" y2="2" stroke="#24170e" stroke-width="1.2"/>
  <circle cx="20" cy="4.4" r="1.1" fill="#f6d56f" stroke="#24170e" stroke-width="0.7"/>
  <path d="M20 2.2 L25.8 3.2 L24.2 4.3 L25.5 5.4 L20 4.5 Z" fill="#c83f2c" stroke="#24170e" stroke-width="0.8"/>
  <path d="M20.6 3.3 L23.5 3.6" stroke="#f6d56f" stroke-width="0.8"/>

  <!-- Central keep arched windows -->
  <path d="M17.2 18.4 A1 1 0 0 1 19.2 18.4 L19.2 20.6 L17.2 20.6 Z" fill="#2c1b10"/>
  <path d="M20.8 18.4 A1 1 0 0 1 22.8 18.4 L22.8 20.6 L20.8 20.6 Z" fill="#2c1b10"/>
  <line x1="16.9" y1="20.7" x2="19.5" y2="20.7" stroke="#f6e9c8" stroke-width="0.7"/>
  <line x1="20.5" y1="20.7" x2="23.1" y2="20.7" stroke="#e5cc98" stroke-width="0.7"/>

  <!-- Left flanking round tower -->
  <path d="M7.6 17.5 L12.8 17.5 L12.8 29.5 L7.6 29.5 Z" fill="#f3e6c8" stroke="#24170e" stroke-width="1.2"/>
  <path d="M10.4 17.5 L12.8 17.5 L12.8 29.5 L10.4 29.5 Z" fill="#d1b887"/>
  <rect x="7" y="16.4" width="6.4" height="1.8" fill="#efe1bf" stroke="#24170e" stroke-width="1"/>
  <path d="M6.2 16.5 L10.2 9.4 L14.2 16.5 Z" fill="#c0412e" stroke="#24170e" stroke-width="1.2"/>
  <path d="M10.2 9.4 L14.2 16.5 L10.6 16.5 Z" fill="#892519"/>
  <line x1="9.6" y1="10.8" x2="7.9" y2="15.4" stroke="#e4725a" stroke-width="0.9"/>
  <line x1="10.2" y1="9.4" x2="10.2" y2="7.4" stroke="#24170e" stroke-width="1"/>
  <circle cx="10.2" cy="8.4" r="0.9" fill="#f6d56f" stroke="#24170e" stroke-width="0.6"/>
  <path d="M9.4 20.6 A0.8 0.8 0 0 1 11 20.6 L11 22.6 L9.4 22.6 Z" fill="#2c1b10"/>

  <!-- Right flanking round tower -->
  <path d="M27.2 17.5 L32.4 17.5 L32.4 29.5 L27.2 29.5 Z" fill="#ead8b2" stroke="#24170e" stroke-width="1.2"/>
  <path d="M29.8 17.5 L32.4 17.5 L32.4 29.5 L29.8 29.5 Z" fill="#bfa26e"/>
  <rect x="26.6" y="16.4" width="6.4" height="1.8" fill="#e5d0a4" stroke="#24170e" stroke-width="1"/>
  <path d="M25.8 16.5 L29.8 9.4 L33.8 16.5 Z" fill="#b63b2a" stroke="#24170e" stroke-width="1.2"/>
  <path d="M29.8 9.4 L33.8 16.5 L30.2 16.5 Z" fill="#7c2015"/>
  <line x1="29.2" y1="10.8" x2="27.5" y2="15.4" stroke="#de6751" stroke-width="0.9"/>
  <line x1="29.8" y1="9.4" x2="29.8" y2="7.4" stroke="#24170e" stroke-width="1"/>
  <circle cx="29.8" cy="8.4" r="0.9" fill="#f6d56f" stroke="#24170e" stroke-width="0.6"/>
  <path d="M29 20.6 A0.8 0.8 0 0 1 30.6 20.6 L30.6 22.6 L29 22.6 Z" fill="#2c1b10"/>

  <!-- Foreground crenellated ivory curtain wall -->
  <path d="M5.6 24.4 L8 24.4 L8 23.2 L10.2 23.2 L10.2 24.4 L12.4 24.4 L12.4 23.2 L14.6 23.2 L14.6 24.4 L16.2 24.4 L16.2 22.5 L23.8 22.5 L23.8 24.4 L25.4 24.4 L25.4 23.2 L27.6 23.2 L27.6 24.4 L29.8 24.4 L29.8 23.2 L32 23.2 L32 24.4 L34.4 24.4 L34.4 31.2 Q20 35.6 5.6 31.2 Z" fill="#f3e6c7" stroke="#24170e" stroke-width="1.35"/>
  <path d="M20 22.5 L23.8 22.5 L23.8 24.4 L25.4 24.4 L25.4 23.2 L27.6 23.2 L27.6 24.4 L29.8 24.4 L29.8 23.2 L32 23.2 L32 24.4 L34.4 24.4 L34.4 31.2 Q27.2 33.4 20 33.4 Z" fill="#d3bb8b"/>

  <!-- Wall masonry courses & hatching -->
  <path d="M6.4 27.2 Q11 28.4 15.8 28.4 M24.2 28.4 Q29 28.4 33.6 27.2" stroke="#9e8255" stroke-width="0.7" opacity="0.8"/>
  <path d="M6.4 29.5 Q11 30.8 15.8 30.8 M24.2 30.8 Q29 30.8 33.6 29.5" stroke="#8a6e43" stroke-width="0.7" opacity="0.75"/>
  <path d="M9.8 25.4 L9.8 27.2 M13.4 27.9 L13.4 29.8 M27 25.4 L27 27.2 M30.4 27.9 L30.4 29.8" stroke="#8a6e43" stroke-width="0.65" opacity="0.75"/>
  <!-- Re-stroke wall silhouette cleanly -->
  <path d="M5.6 24.4 L8 24.4 L8 23.2 L10.2 23.2 L10.2 24.4 L12.4 24.4 L12.4 23.2 L14.6 23.2 L14.6 24.4 L16.2 24.4 L16.2 22.5 L23.8 22.5 L23.8 24.4 L25.4 24.4 L25.4 23.2 L27.6 23.2 L27.6 24.4 L29.8 24.4 L29.8 23.2 L32 23.2 L32 24.4 L34.4 24.4 L34.4 31.2 Q20 35.6 5.6 31.2 Z" stroke="#24170e" stroke-width="1.3"/>

  <!-- Gatehouse pediment & gilded arched portal -->
  <path d="M15.4 22.6 L20 19.6 L24.6 22.6 Z" fill="#b93e2d" stroke="#24170e" stroke-width="1.1"/>
  <path d="M20 19.6 L24.6 22.6 L20 22.6 Z" fill="#892519"/>
  <circle cx="20" cy="21.4" r="0.85" fill="#f6d56f" stroke="#24170e" stroke-width="0.5"/>
  <path d="M16.8 33.1 L16.8 28.1 A3.2 3.2 0 0 1 23.2 28.1 L23.2 33.1 Z" fill="#3a2314" stroke="#24170e" stroke-width="1.2"/>
  <path d="M16.2 33 L16.2 28 A3.8 3.8 0 0 1 23.8 28 L23.8 33" stroke="#e2b448" stroke-width="0.95"/>
  <line x1="20" y1="24.9" x2="20" y2="33" stroke="#1e120a" stroke-width="0.8"/>
  <path d="M17.5 29 L22.5 29 M17.5 31.1 L22.5 31.1" stroke="#6f4b2a" stroke-width="0.6"/>
  <circle cx="18.7" cy="29.9" r="0.55" fill="#f2ca63"/>
  <circle cx="21.3" cy="29.9" r="0.55" fill="#f2ca63"/>

  <!-- Outer gold base trim line -->
  <path d="M5.7 31.1 Q20 35.4 34.3 31.1" stroke="#d4a238" stroke-width="0.9" opacity="0.85"/>
</svg>`,

  // Heavy fortified stronghold: rocky plinth, battered ivory bastion keep, red-roofed corner turrets, portcullis & gold crest.
  stronghold: `<svg ${ATTRS} role="img" aria-label="Stronghold">
  <!-- Ground shadow & craggy parchment halo -->
  <ellipse cx="20" cy="34" rx="16.4" ry="4.4" fill="#181b0c" fill-opacity="0.45"/>
  <path d="M4.2 32.5 L6.4 27 L5.5 20.5 L7.2 14.2 L10.2 10.2 L12.5 13 L15 11.5 L15 7.5 L20 5 L25 7.5 L25 11.5 L27.5 13 L29.8 10.2 L32.8 14.2 L34.5 20.5 L33.6 27 L35.8 32.5 Q20 36.8 4.2 32.5 Z" fill="#f7eed8" stroke="#f7eed8" stroke-width="2.1" stroke-opacity="0.42"/>

  <!-- Raised central square keep -->
  <rect x="13.8" y="9.8" width="12.4" height="15" fill="#efe1be" stroke="#24170e" stroke-width="1.3"/>
  <rect x="20" y="9.8" width="6.2" height="15" fill="#c9ad78"/>
  <!-- Steep pitched red keep roof with gold ridge -->
  <path d="M12.6 10.5 L15.2 6.2 L24.8 6.2 L27.4 10.5 Z" fill="#b63b2a" stroke="#24170e" stroke-width="1.25"/>
  <path d="M20 6.2 L24.8 6.2 L27.4 10.5 L20 10.5 Z" fill="#822217"/>
  <line x1="15.2" y1="6.2" x2="24.8" y2="6.2" stroke="#f2ca63" stroke-width="1.3"/>
  <line x1="14.2" y1="8.7" x2="25.8" y2="8.7" stroke="#5e1710" stroke-width="0.65" opacity="0.7"/>
  <!-- Keep banners leaning outward -->
  <line x1="15" y1="6.2" x2="12.5" y2="2.6" stroke="#24170e" stroke-width="1"/>
  <path d="M12.7 2.8 L8.5 3.6 L9.9 4.8 L8.8 5.9 L13.4 4.8 Z" fill="#c43d2b" stroke="#24170e" stroke-width="0.8"/>
  <line x1="25" y1="6.2" x2="27.5" y2="2.6" stroke="#24170e" stroke-width="1"/>
  <path d="M27.3 2.8 L31.5 3.6 L30.1 4.8 L31.2 5.9 L26.6 4.8 Z" fill="#a82f20" stroke="#24170e" stroke-width="0.8"/>
  <!-- Keep corbels & arrow slits -->
  <path d="M13.8 11.4 L26.2 11.4" stroke="#24170e" stroke-width="0.9"/>
  <path d="M15.4 10.4 V11.4 M17.7 10.4 V11.4 M20 10.4 V11.4 M22.3 10.4 V11.4 M24.6 10.4 V11.4" stroke="#5a3f24" stroke-width="0.75"/>
  <path d="M16.9 13.8 V17.2 M16.1 15.1 H17.7" stroke="#24170e" stroke-width="1.25"/>
  <path d="M23.1 13.8 V17.2 M22.3 15.1 H23.9" stroke="#24170e" stroke-width="1.25"/>

  <!-- Stout flanking bastion corner towers -->
  <path d="M5.8 16.5 L12.4 16.5 L12.8 30.8 L5 30.8 Z" fill="#f3e6c7" stroke="#24170e" stroke-width="1.3"/>
  <path d="M9.4 16.5 L12.4 16.5 L12.8 30.8 L9.4 30.8 Z" fill="#cbb07c"/>
  <path d="M4.8 16.6 L9.1 9.6 L13.4 16.6 Z" fill="#be402d" stroke="#24170e" stroke-width="1.25"/>
  <path d="M9.1 9.6 L13.4 16.6 L9.4 16.6 Z" fill="#852318"/>
  <line x1="8.4" y1="11.2" x2="6.5" y2="15.5" stroke="#e4725a" stroke-width="0.9"/>
  <circle cx="9.1" cy="8.9" r="0.9" fill="#f6d56f" stroke="#24170e" stroke-width="0.6"/>
  <rect x="5.2" y="16.2" width="7.8" height="2" fill="#efe1bf" stroke="#24170e" stroke-width="1"/>
  <path d="M8.7 21.5 V24.5 M7.9 22.8 H9.5" stroke="#24170e" stroke-width="1.1"/>

  <path d="M27.6 16.5 L34.2 16.5 L35 30.8 L27.2 30.8 Z" fill="#ead7b0" stroke="#24170e" stroke-width="1.3"/>
  <path d="M31.1 16.5 L34.2 16.5 L35 30.8 L31.1 30.8 Z" fill="#b89964"/>
  <path d="M26.6 16.6 L30.9 9.6 L35.2 16.6 Z" fill="#b13726" stroke="#24170e" stroke-width="1.25"/>
  <path d="M30.9 9.6 L35.2 16.6 L31.2 16.6 Z" fill="#771e14"/>
  <line x1="30.2" y1="11.2" x2="28.3" y2="15.5" stroke="#dc654f" stroke-width="0.9"/>
  <circle cx="30.9" cy="8.9" r="0.9" fill="#f6d56f" stroke="#24170e" stroke-width="0.6"/>
  <rect x="27" y="16.2" width="7.8" height="2" fill="#e5d0a4" stroke="#24170e" stroke-width="1"/>
  <path d="M30.9 21.5 V24.5 M30.1 22.8 H31.7" stroke="#24170e" stroke-width="1.1"/>

  <!-- Thick main battered fortress wall with projecting merlons -->
  <path d="M11.2 21.2 L13.4 21.2 L13.4 19.6 L15.6 19.6 L15.6 21.2 L17.4 21.2 L17.4 19.6 L22.6 19.6 L22.6 21.2 L24.4 21.2 L24.4 19.6 L26.6 19.6 L26.6 21.2 L28.8 21.2 L29.6 31.6 L10.4 31.6 Z" fill="#f2e4c4" stroke="#24170e" stroke-width="1.35"/>
  <path d="M20 19.6 L22.6 19.6 L22.6 21.2 L24.4 21.2 L24.4 19.6 L26.6 19.6 L26.6 21.2 L28.8 21.2 L29.6 31.6 L20 31.6 Z" fill="#cbb07c"/>
  <!-- Masonry courses & cross-hatching -->
  <path d="M11.4 24.4 H15.8 M24.2 24.4 H28.8 M11 27.6 H15.6 M24.4 27.6 H29.1" stroke="#8a6e43" stroke-width="0.7" opacity="0.8"/>
  <path d="M12.6 22.1 V24.2 M27.2 24.5 V27.4 M26.1 27.9 V30.4" stroke="#7c6038" stroke-width="0.65" opacity="0.75"/>
  <path d="M11.2 21.2 L13.4 21.2 L13.4 19.6 L15.6 19.6 L15.6 21.2 L17.4 21.2 L17.4 19.6 L22.6 19.6 L22.6 21.2 L24.4 21.2 L24.4 19.6 L26.6 19.6 L26.6 21.2 L28.8 21.2 L29.6 31.6 L10.4 31.6 Z" stroke="#24170e" stroke-width="1.3"/>

  <!-- Heraldic gold & crimson shield above the gate -->
  <path d="M17.5 19.1 L22.5 19.1 L22.5 21.5 Q22.5 23.6 20 24.6 Q17.5 23.6 17.5 21.5 Z" fill="#b93e2d" stroke="#24170e" stroke-width="1"/>
  <path d="M18.1 19.6 L21.9 19.6 L21.9 21.4 Q21.9 23.1 20 23.9 Q18.1 23.1 18.1 21.4 Z" stroke="#f4d06f" stroke-width="0.85"/>
  <path d="M20 20.4 L20.5 21.4 L21.5 21.5 L20.7 22.2 L20.9 23.1 L20 22.6 L19.1 23.1 L19.3 22.2 L18.5 21.5 L19.5 21.4 Z" fill="#f6d56f"/>

  <!-- Iron portcullis gate -->
  <path d="M16.2 31.6 L16.2 27.6 A3.8 3.2 0 0 1 23.8 27.6 L23.8 31.6 Z" fill="#2c1b10" stroke="#24170e" stroke-width="1.25"/>
  <path d="M17.8 25.4 V31.4 M20 24.7 V31.4 M22.2 25.4 V31.4 M16.4 27.9 H23.6 M16.4 29.8 H23.6" stroke="#c89e47" stroke-width="0.8"/>

  <!-- Craggy ivory-brown rock base -->
  <path d="M3.9 32.5 L6.4 29.3 L10.6 30.2 L14.8 31.2 L25.2 31.2 L29.4 30.2 L33.6 29.3 L36.1 32.5 L31.2 34.4 L20 35.3 L8.8 34.4 Z" fill="#b49c76" stroke="#24170e" stroke-width="1.25"/>
  <path d="M3.9 32.5 L6.4 29.3 L10.6 30.2 L12.2 33.8 L8.8 34.4 Z" fill="#dfd0ad"/>
  <path d="M27.8 33.8 L29.4 30.2 L33.6 29.3 L36.1 32.5 L31.2 34.4 Z" fill="#8b7350"/>
  <path d="M14.8 31.2 L25.2 31.2 L26.5 34.7 L13.5 34.7 Z" fill="#cbb792"/>
  <path d="M16.2 31.3 L23.8 31.3 L24.6 34.8 L15.4 34.8 Z" fill="#9a825c" stroke="#24170e" stroke-width="0.85"/>
  <path d="M3.9 32.5 L6.4 29.3 L10.6 30.2 L14.8 31.2 L25.2 31.2 L29.4 30.2 L33.6 29.3 L36.1 32.5 L31.2 34.4 L20 35.3 L8.8 34.4 Z" stroke="#24170e" stroke-width="1.2"/>
</svg>`,

  // Harbor port: curved painted sea basin, ivory quay & lighthouse with red roof & glowing lantern, billowing merchant ship.
  port: `<svg ${ATTRS} role="img" aria-label="Port">
  <!-- Ground shadow & sea basin medallion -->
  <ellipse cx="20" cy="30.2" rx="16.8" ry="6.7" fill="#181b0c" fill-opacity="0.4"/>
  <ellipse cx="20" cy="28.6" rx="16.2" ry="6.6" fill="#2f5666" stroke="#f7eed8" stroke-width="1.8" stroke-opacity="0.65"/>
  <ellipse cx="20" cy="28.6" rx="16.2" ry="6.6" fill="#3b6b7d" stroke="#24170e" stroke-width="1.35"/>
  <ellipse cx="20.8" cy="28" rx="13.4" ry="4.5" fill="#5b8fa0"/>
  <!-- Deep water rim -->
  <path d="M6.2 31.4 Q20 36.2 33.8 31.4 Q20 34.2 6.2 31.4 Z" fill="#254452"/>

  <!-- Harbor stone quay & red-roofed warehouse on left -->
  <path d="M5.2 26.8 L17.6 25.4 L18.2 28.4 L12.4 30.8 L5.2 28.8 Z" fill="#e6d4ad" stroke="#24170e" stroke-width="1.2"/>
  <path d="M12.4 28.2 L18.2 26.6 L18.2 28.4 L12.4 30.8 Z" fill="#b89a67" stroke="#24170e" stroke-width="0.9"/>
  <path d="M5.4 27 L12.4 28.4 L12.4 30.6 L5.4 28.8 Z" fill="#cfb688"/>
  <!-- Timber pier pilings -->
  <line x1="14.2" y1="27.8" x2="14.2" y2="30.5" stroke="#4a2d16" stroke-width="1.5"/>
  <line x1="16.6" y1="27.1" x2="16.6" y2="29.8" stroke="#4a2d16" stroke-width="1.5"/>
  <!-- Small red-roofed customs warehouse -->
  <rect x="6.6" y="21.4" width="6.2" height="5.4" fill="#f3e6c7" stroke="#24170e" stroke-width="1.15"/>
  <path d="M5.8 21.8 L9.7 17.8 L13.6 21.8 Z" fill="#b63b2a" stroke="#24170e" stroke-width="1.15"/>
  <path d="M9.7 17.8 L13.6 21.8 L9.9 21.8 Z" fill="#842217"/>
  <path d="M8.8 26.8 L8.8 24.4 A1.1 1 0 0 1 11 24.4 L11 26.8 Z" fill="#3a2314"/>

  <!-- Harbor ivory lighthouse with red cap & glowing gold lantern -->
  <path d="M11.6 13.8 L16.2 13.8 L17 25.8 L10.8 25.8 Z" fill="#f6ecd4" stroke="#24170e" stroke-width="1.2"/>
  <path d="M14 13.8 L16.2 13.8 L17 25.8 L14 25.8 Z" fill="#d1b788"/>
  <!-- Painted red band on lighthouse -->
  <path d="M11.2 18.8 L16.6 18.8 L16.7 21.2 L11.1 21.2 Z" fill="#b93e2d"/>
  <path d="M14 18.8 L16.6 18.8 L16.7 21.2 L14 21.2 Z" fill="#892519"/>
  <path d="M11.6 13.8 L16.2 13.8 L17 25.8 L10.8 25.8 Z" stroke="#24170e" stroke-width="1.15"/>
  <!-- Lantern gallery & golden light -->
  <rect x="10.8" y="12.8" width="6.2" height="1.4" fill="#d9a83a" stroke="#24170e" stroke-width="0.9"/>
  <rect x="12" y="10.4" width="3.8" height="2.6" fill="#fce38a" stroke="#24170e" stroke-width="1"/>
  <path d="M13.9 10.4 V13" stroke="#24170e" stroke-width="0.65"/>
  <!-- Soft light gleam rays -->
  <path d="M10.4 11.4 L8.6 10.9 M17.4 11.4 L19.4 10.9" stroke="#fce38a" stroke-width="0.95" opacity="0.9"/>
  <!-- Red conical cap & gold finial -->
  <path d="M11.1 10.6 L13.9 6.6 L16.7 10.6 Z" fill="#c0412e" stroke="#24170e" stroke-width="1.15"/>
  <path d="M13.9 6.6 L16.7 10.6 L14 10.6 Z" fill="#852318"/>
  <circle cx="13.9" cy="5.9" r="0.95" fill="#f6d56f" stroke="#24170e" stroke-width="0.65"/>

  <!-- Medieval merchant ship with billowing ivory sail -->
  <!-- Rigging -->
  <line x1="25.2" y1="6.8" x2="18.6" y2="25.8" stroke="#3f2511" stroke-width="0.7"/>
  <line x1="25.2" y1="6.8" x2="32.8" y2="25.6" stroke="#3f2511" stroke-width="0.7"/>
  <!-- Mast -->
  <line x1="25.2" y1="26.2" x2="25.2" y2="5.6" stroke="#472a13" stroke-width="1.6"/>
  <!-- Yardarm -->
  <line x1="18.6" y1="11.2" x2="31.8" y2="12.2" stroke="#543318" stroke-width="1.1"/>
  <!-- Billowing ivory square/lateen sail -->
  <path d="M19.2 11.5 Q25.8 11.4 31.4 12.2 Q34 18.2 30.8 23.8 Q25 22.4 18.8 23 Q21.8 17.6 19.2 11.5 Z" fill="#faf2df" stroke="#24170e" stroke-width="1.2"/>
  <path d="M27.6 11.9 L31.4 12.2 Q34 18.2 30.8 23.8 L27.6 23.1 Q29.8 17.6 27.6 11.9 Z" fill="#e1cda2"/>
  <!-- Crimson sail stripe & gold emblem -->
  <path d="M20.3 15.8 Q26 15.5 32.1 16.4 L32.2 18.1 Q26 17.2 20.1 17.6 Z" fill="#b93e2d"/>
  <circle cx="26.4" cy="19.9" r="1.45" fill="#e6b84a" stroke="#24170e" stroke-width="0.6"/>
  <!-- Red masthead streamer -->
  <path d="M25.2 5.9 L30.8 7.1 L29.2 8.2 L30.4 9.1 L25.2 8 Z" fill="#c83f2c" stroke="#24170e" stroke-width="0.8"/>
  <circle cx="25.2" cy="5.5" r="0.85" fill="#f6d56f" stroke="#24170e" stroke-width="0.6"/>

  <!-- Timber hull with gold rail trim -->
  <path d="M17.2 25.4 L33.6 24.4 L35.2 22.8 L34.6 26.8 Q31.4 30.4 25.4 30.4 Q19.2 30.4 16.8 27.2 Z" fill="#7c4e28" stroke="#24170e" stroke-width="1.25"/>
  <path d="M17.2 26.9 Q25.6 27.6 34.4 25.8" stroke="#d9a83a" stroke-width="1.05"/>
  <path d="M18 28.4 Q25.4 29.4 33.4 27.4" stroke="#472811" stroke-width="0.9"/>
  <!-- High curved stern castle accent -->
  <path d="M31.6 24.5 L34.8 22.8 L34.6 25.5 L31.6 26 Z" fill="#b63b2a" stroke="#24170e" stroke-width="0.85"/>
  <!-- Bowsprit -->
  <line x1="17.2" y1="25.5" x2="14.2" y2="23.5" stroke="#4a2d16" stroke-width="1.2"/>

  <!-- Crisp ivory painted water ripples & foam curls -->
  <path d="M6.4 30.4 Q9.2 29.2 12 30.4 Q14.8 31.6 17.6 30.3" stroke="#f4ead2" stroke-width="1.15"/>
  <path d="M16.2 31.5 Q20.4 30.2 24.6 31.6 Q28.8 32.8 33.2 30.8" stroke="#f6ecd4" stroke-width="1.25"/>
  <path d="M10.4 32.8 Q14.5 31.8 18.6 32.9" stroke="#a6ced9" stroke-width="0.95"/>
  <path d="M23.2 33.1 Q26.8 32.2 29.8 33" stroke="#a6ced9" stroke-width="0.9"/>
</svg>`,

  // Regal miniature champion token: gold filigree halo, billowing red cloak, ivory & gold armor, plumed helm, raised blade & shield.
  hero: `<svg ${ATTRS} role="img" aria-label="Hero">
  <!-- Ground shadow & sculpted ivory-gold miniature plinth -->
  <ellipse cx="20" cy="34.2" rx="13.5" ry="4.2" fill="#181b0c" fill-opacity="0.46"/>
  <path d="M9.6 32.2 Q20 35.8 30.4 32.2 L30.4 34 Q20 37.8 9.6 34 Z" fill="#9c7322" stroke="#24170e" stroke-width="1.2"/>
  <ellipse cx="20" cy="32.2" rx="10.4" ry="3.2" fill="#f2e4c4" stroke="#24170e" stroke-width="1.2"/>
  <ellipse cx="20" cy="32.2" rx="8.2" ry="2.2" stroke="#d4a238" stroke-width="0.9"/>

  <!-- Ornate gold starburst / filigree halo behind hero for instant map readability -->
  <circle cx="20" cy="17.8" r="11.2" fill="#f7eed8" fill-opacity="0.18" stroke="#f7eed8" stroke-width="1.6" stroke-opacity="0.5"/>
  <circle cx="20" cy="17.8" r="10.2" fill="#3a2614" fill-opacity="0.32" stroke="#e5b84b" stroke-width="1.25"/>
  <path d="M20 4.6 L21.1 7.2 L20 6.5 L18.9 7.2 Z" fill="#f6d56f" stroke="#24170e" stroke-width="0.65"/>

  <!-- Sweeping crimson royal cape -->
  <path d="M14.5 16.5 Q10.5 23.4 9.6 30.8 Q14.5 29.8 18.2 31.6 L25.5 31 Q29.4 24.4 25.8 16.5 Z" fill="#b63b2a" stroke="#24170e" stroke-width="1.25"/>
  <path d="M20.2 17 L25.8 16.5 Q29.4 24.4 25.5 31 L20.2 31.2 Z" fill="#822217"/>
  <path d="M14 21.8 Q12.2 26 12 29.4" stroke="#df6d54" stroke-width="0.95"/>
  <!-- Gold hem border on cape -->
  <path d="M10.4 30 Q14.4 29.1 17.8 30.6" stroke="#f0c75a" stroke-width="0.85"/>

  <!-- Raised gilded curved blade / scimitar -->
  <path d="M25.8 17.6 L30.8 11.4 Q34.2 7.8 35.4 5.2 Q35 9.8 31.6 13.8 L27.2 18.8 Z" fill="#faf2df" stroke="#24170e" stroke-width="1.15"/>
  <path d="M31.6 13.8 Q34.5 10.2 35.4 5.2 Q34.2 8.8 30.8 12.6 Z" fill="#cbbe9e"/>
  <line x1="25.2" y1="16.4" x2="29" y2="19.6" stroke="#e6b84a" stroke-width="1.8"/>
  <line x1="25.2" y1="16.4" x2="29" y2="19.6" stroke="#24170e" stroke-width="0.6"/>
  <path d="M27 18.2 L25.6 20.6" stroke="#4c2c13" stroke-width="1.5"/>
  <circle cx="25.4" cy="21" r="0.9" fill="#f6d56f" stroke="#24170e" stroke-width="0.55"/>

  <!-- Armored legs & boots -->
  <path d="M16.2 25.4 L15.4 31.4 L18.6 31.6 L19.6 26.2 Z" fill="#efe1be" stroke="#24170e" stroke-width="1.1"/>
  <path d="M20.4 26.2 L21.4 31.6 L24.6 31.4 L23.8 25.4 Z" fill="#cbb07c" stroke="#24170e" stroke-width="1.1"/>
  <path d="M15 31.2 L18.8 31.2 L18.8 32.6 L14.2 32.6 Z" fill="#5b371b" stroke="#24170e" stroke-width="0.9"/>
  <path d="M21.2 31.2 L25 31.2 L25.8 32.6 L21.2 32.6 Z" fill="#462812" stroke="#24170e" stroke-width="0.9"/>

  <!-- Ivory & gold breastplate cuirass + red sash belt -->
  <path d="M15 16.8 L25 16.8 L24 25.6 L16 25.6 Z" fill="#f4e8ca" stroke="#24170e" stroke-width="1.25"/>
  <path d="M20 16.8 L25 16.8 L24 25.6 L20 25.6 Z" fill="#d0b583"/>
  <path d="M20 16.8 L20 23.8" stroke="#c89a32" stroke-width="0.95"/>
  <path d="M15.8 23.4 L24.2 23.4 L24 25.4 L16 25.4 Z" fill="#b93e2d" stroke="#24170e" stroke-width="0.95"/>
  <rect x="18.7" y="23.2" width="2.6" height="2.4" rx="0.4" fill="#f6d56f" stroke="#24170e" stroke-width="0.7"/>

  <!-- Sculpted gold pauldrons -->
  <path d="M12.6 18.6 A3.4 3.2 0 0 1 17.2 16.2 L16.2 19.8 Z" fill="#e6b84a" stroke="#24170e" stroke-width="1.15"/>
  <path d="M27.4 18.6 A3.4 3.2 0 0 0 22.8 16.2 L23.8 19.8 Z" fill="#c7952d" stroke="#24170e" stroke-width="1.15"/>

  <!-- Crested medieval helm & sweeping crimson plume -->
  <path d="M19.8 7.8 Q14.8 4.2 11.4 7.6 Q14.2 8.2 14.8 10.6 Q16.8 9.2 19.8 9.4 Z" fill="#d64a35" stroke="#24170e" stroke-width="1.1"/>
  <path d="M13 7.1 Q15.8 6 18.8 8.2" stroke="#f08368" stroke-width="0.85"/>
  <!-- Helm dome -->
  <path d="M16.2 14.6 Q15.8 8.8 20 8.2 Q24.2 8.8 23.8 14.6 Q22.2 17.2 20 17.6 Q17.8 17.2 16.2 14.6 Z" fill="#f6ecd4" stroke="#24170e" stroke-width="1.25"/>
  <path d="M20 8.2 Q24.2 8.8 23.8 14.6 Q22.2 17.2 20 17.6 Z" fill="#d1b887"/>
  <!-- Gold helmet crown band & visor T-slit -->
  <path d="M16.4 12.6 Q20 11.6 23.6 12.6" stroke="#dfb043" stroke-width="1.3"/>
  <path d="M17.8 13.8 L22.2 13.8 M20 13.8 L20 16.2" stroke="#24170e" stroke-width="1.3"/>
  <circle cx="20" cy="8.2" r="1" fill="#f6d56f" stroke="#24170e" stroke-width="0.6"/>

  <!-- Crimson & gold kite shield on left arm -->
  <path d="M9 19.2 L16.2 19.2 L16.2 23.8 Q16.2 27.6 12.6 29.8 Q9 27.6 9 23.8 Z" fill="#b93e2d" stroke="#24170e" stroke-width="1.25"/>
  <path d="M12.6 19.2 L16.2 19.2 L16.2 23.8 Q16.2 27.6 12.6 29.8 Z" fill="#852318"/>
  <path d="M10.1 20.2 L15.1 20.2 L15.1 23.7 Q15.1 26.6 12.6 28.4 Q10.1 26.6 10.1 23.7 Z" stroke="#f2ca63" stroke-width="0.95"/>
  <!-- Gold star/sun emblem on shield -->
  <path d="M12.6 21.6 L13.4 23.2 L14.9 23.4 L13.7 24.4 L14 25.9 L12.6 25.1 L11.2 25.9 L11.5 24.4 L10.3 23.4 L11.8 23.2 Z" fill="#fce38a" stroke="#24170e" stroke-width="0.45"/>
</svg>`,
};

export function icon(type) {
  const key = String(type ?? '').trim().toLowerCase();
  return ICONS[key] ?? '';
}
