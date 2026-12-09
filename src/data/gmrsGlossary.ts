export type GmrsTermId =
  | 'standard-pair'
  | 'split-custom'
  | 'strong-los'
  | 'fringe-los'
  | 'blocked-los'
  | 'tx-rx'
  | 'rx-only'
  | 'tx-rx-tone'
  | 'privacy-code'
  | 'est-range';

export type GlossaryBadgeTone = 'emerald' | 'amber' | 'red' | 'sky' | 'slate';

export type GlossaryBadgeIcon =
  | 'check'
  | 'sliders'
  | 'signal'
  | 'mountain'
  | 'shield'
  | 'radio'
  | 'volume'
  | 'tone'
  | 'code';

export interface GmrsGlossaryTerm {
  id: GmrsTermId;
  title: string;
  badgeLabel: string;
  badgeTone: GlossaryBadgeTone;
  badgeIcon: GlossaryBadgeIcon;
  category:
    | 'Channel Pairing'
    | 'Signal & Line of Sight'
    | 'Transmit Mode'
    | 'Tones & Privacy Codes';
  summary: string;
  plainEnglish: string;
  radioAction: string;
  trailTip?: string;
}

export const GMRS_GLOSSARY: GmrsGlossaryTerm[] = [
  {
    id: 'standard-pair',
    title: 'Standard Pair',
    badgeLabel: 'Standard Pair',
    badgeTone: 'emerald',
    badgeIcon: 'check',
    category: 'Channel Pairing',
    summary: 'Plug-and-play GMRS repeater channel using one matching tone.',
    plainEnglish:
      'This repeater uses a standard GMRS repeater channel (RPTR 15–22 / CH 23–30) with the normal +5.0 MHz offset and the exact same squelch tone for both transmitting (TX) and receiving (RX). Almost every GMRS handheld and mobile radio supports this out of the box.',
    radioAction:
      'Pick the matching pre-programmed repeater channel on your radio (for example, RPTR 20 or CH 28) and set one single CTCSS tone or Privacy Code. No custom programming needed.',
    trailTip:
      'If you have a Midland, Rugged, Wouxun, or BTECH GMRS radio, Standard Pair repeaters are the easiest to tune on the fly.',
  },
  {
    id: 'split-custom',
    title: 'Split / Custom',
    badgeLabel: 'Split / Custom',
    badgeTone: 'amber',
    badgeIcon: 'sliders',
    category: 'Channel Pairing',
    summary: 'Uses separate TX and RX tones, a digital code, or a non-standard setup.',
    plainEnglish:
      'Instead of using the same tone to talk and listen, this repeater uses different TX (uplink) and RX (downlink) tones—for example, transmitting a CTCSS tone to unlock the repeater while leaving RX open (CSQ), or using a digital DTCS code. Some budget radios only let you pick one shared tone and cannot do split tones.',
    radioAction:
      'Set the TX Tone (sometimes called T-CTCS) to unlock the repeater, and set the RX Tone (R-CTCS) separately—or leave RX Tone OFF (CSQ) so you still hear everyone clearly.',
    trailTip:
      'If your radio only supports a single shared tone and the repeater says RX = CSQ (None), leaving RX tone OFF or programming via CHIRP works best.',
  },
  {
    id: 'strong-los',
    title: 'Strong LOS (Line of Sight)',
    badgeLabel: 'Strong LOS',
    badgeTone: 'emerald',
    badgeIcon: 'signal',
    category: 'Signal & Line of Sight',
    summary: 'You are well within the repeater’s calculated UHF radio horizon.',
    plainEnglish:
      'GMRS runs on UHF radio waves, which travel mostly in straight lines—just like a beam of light. "Strong LOS" means this repeater tower is high enough and close enough that Earth’s curvature will not block your signal.',
    radioAction:
      'You have a strong chance of hitting this repeater cleanly with a standard handheld or mobile GMRS radio. Key up briefly with your FCC callsign to test.',
    trailTip:
      'Even with Strong LOS, standing inside a deep canyon or behind a solid rock wall right next to you can still shadow a UHF signal.',
  },
  {
    id: 'fringe-los',
    title: 'Check Terrain / Fringe',
    badgeLabel: 'Check Terrain / Fringe',
    badgeTone: 'amber',
    badgeIcon: 'mountain',
    category: 'Signal & Line of Sight',
    summary: 'Near the edge of radio range—terrain ridges will make or break it.',
    plainEnglish:
      'You are getting close to the repeater’s theoretical UHF horizon. Your signal might come through loud and clear from an open hilltop, or break up with static if a mountain ridge sits between you and the tower.',
    radioAction:
      'Switch to Map View (Topo Contours) to check for mountain ridges along the dashed sightline. If you hear static, move to higher ground, step outside your vehicle, or use an external roof antenna.',
    trailTip:
      'Gaining just 50–100 feet of elevation on a desert ridge can turn a choppy Fringe signal into crystal-clear audio.',
  },
  {
    id: 'blocked-los',
    title: 'Likely Blocked / Out of Range',
    badgeLabel: 'Likely Blocked / Out of Range',
    badgeTone: 'red',
    badgeIcon: 'shield',
    category: 'Signal & Line of Sight',
    summary: 'Beyond the calculated UHF radio horizon from your current spot.',
    plainEnglish:
      'Based on your distance and elevation compared to the repeater tower, this site is past the normal UHF line-of-sight horizon. Earth’s curvature and intervening terrain will almost certainly block a standard GMRS signal.',
    radioAction:
      'Skip this repeater for now and choose a closer green "Strong LOS" site instead—unless you are climbing to a high mountain summit where your elevation advantage opens up the horizon.',
    trailTip:
      'Keep "In Range Only" turned ON in the filter bar to hide Out of Range repeaters automatically while driving.',
  },
  {
    id: 'tx-rx',
    title: 'TX / RX (Two-Way)',
    badgeLabel: 'TX / RX',
    badgeTone: 'emerald',
    badgeIcon: 'radio',
    category: 'Transmit Mode',
    summary: 'Normal two-way channel—you can both talk (TX) and listen (RX).',
    plainEnglish:
      'TX means Transmit (talking when you press the push-to-talk button) and RX means Receive (listening). A "TX / RX" channel is a normal two-way GMRS repeater or trail channel that lets you talk back and forth.',
    radioAction:
      'Program the frequency, offset (+5.0 MHz for repeaters), and tone, then press PTT to talk. Remember to identify with your FCC GMRS callsign every 15 minutes and at the end of a conversation.',
  },
  {
    id: 'rx-only',
    title: 'RX Only (Listen Only)',
    badgeLabel: 'RX Only · Listen Only',
    badgeTone: 'amber',
    badgeIcon: 'volume',
    category: 'Transmit Mode',
    summary: 'Monitor-only channel—transmit (PTT) is disabled or not permitted.',
    plainEnglish:
      'You can listen to this frequency, but you must NOT transmit on it. Common RX Only channels include NOAA Weather Radio (162.400–162.550 MHz), public safety scanners, or private repeaters you only monitor for road/trail updates.',
    radioAction:
      'Tune the receive frequency to listen, and set Duplex to "OFF" (or enable TX Lockout) in your radio or CHIRP so you never accidentally transmit here.',
    trailTip:
      'Every NOAA Weather channel (WX 1–7) is RX Only with no squelch tone (CSQ).',
  },
  {
    id: 'tx-rx-tone',
    title: 'TX / RX Tone (CTCSS & DTCS)',
    badgeLabel: 'TX / RX Tone',
    badgeTone: 'slate',
    badgeIcon: 'tone',
    category: 'Tones & Privacy Codes',
    summary: 'Sub-audible "key" signal that unlocks a repeater and filters static.',
    plainEnglish:
      'Repeaters use an invisible, sub-audible tone (CTCSS like 141.3 Hz, or digital DTCS like D023N) like a doorway key. Your radio sends the TX Tone (Uplink) so the repeater knows you want to use it. Your radio listens for the RX Tone (Downlink) to keep your speaker quiet until that repeater talks back. "CSQ" or "None" means no tone is needed.',
    radioAction:
      'Always match the TX Tone exactly—if the TX Tone is wrong, you may hear the repeater, but it will ignore you when you press PTT. If unsure about RX Tone, leaving RX Tone OFF (CSQ) ensures you still hear everything.',
    trailTip:
      'Most GMRS repeaters publish one tone (e.g., 141.3 Hz) used for both TX and RX.',
  },
  {
    id: 'privacy-code',
    title: 'GMRS Privacy Code',
    badgeLabel: 'GMRS Code (Privacy Code)',
    badgeTone: 'amber',
    badgeIcon: 'code',
    category: 'Tones & Privacy Codes',
    summary: 'Shorthand number (#1–#38) that consumer radios use instead of Hz.',
    plainEnglish:
      'Many consumer GMRS radios (Midland, Rugged, Motorola) hide the raw CTCSS frequency in Hz and show a simpler "Privacy Code" number from 1 to 38 instead—for example, Privacy Code 22 is the exact same signal as 141.3 Hz. Note: Privacy Codes do NOT encrypt your voice; anyone on the channel without a tone can still hear you.',
    radioAction:
      'If your radio asks for a "Privacy Code" or "Sub-Code", enter the GMRS Code number (e.g., Code 22). If your radio asks for a frequency in Hz (like Baofeng, Wouxun, or BTECH), enter the CTCSS Hz number (e.g., 141.3 Hz).',
    trailTip:
      'TrailRepeater translates both automatically so mixed groups with Midland and Wouxun radios can connect on the first try.',
  },
  {
    id: 'est-range',
    title: 'Estimated Range (~ Range)',
    badgeLabel: '~ Range (Coverage Radius)',
    badgeTone: 'sky',
    badgeIcon: 'signal',
    category: 'Signal & Line of Sight',
    summary: 'Known real-world coverage radius of a specific repeater in miles.',
    plainEnglish:
      'Not all repeaters have the same power, antenna height, or coverage. A closer low-power neighborhood repeater might only reach 10 miles, while a mountaintop repeater further away might cover 35+ miles. Setting a repeater’s ~Range draws its exact coverage circle on Map View and ranks reachable repeaters above closer ones you cannot hit.',
    radioAction:
      'Check the ~ Range box on any repeater card to enter its published or field-tested coverage in miles (e.g., 10 or 34.8). Open Map View to see which green range circles cover your blue GPS dot.',
    trailTip:
      'A further repeater whose green range circle covers your position is almost always a better choice than a closer repeater whose dashed red circle stops short of you.',
  },
];

export function getGmrsTerm(id: GmrsTermId): GmrsGlossaryTerm {
  return GMRS_GLOSSARY.find((term) => term.id === id) ?? GMRS_GLOSSARY[0];
}
