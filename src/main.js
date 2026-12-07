// Israel: original Phaser entry point and game configuration.
import { Start, Level2 } from './scenes/Start.js';
// Arnav's ZIP integration: these end-game scenes came with the playable game.
import { GameOver } from './scenes/GameOver.js';
import { Win } from './scenes/Win.js';
// Israel: added the two-stage scene and weapon-unlock overlay.
import { WeaponUnlock } from './scenes/WeaponUnlock.js';

// Israel: added Level2 and WeaponUnlock to the scene list when expanding the game.
const config = {
    type: Phaser.AUTO,
    title: 'North Pole Run',
    description: '',
    parent: 'game-container',
    width: 1280,
    height: 720,
    backgroundColor: '#000000',
    pixelArt: true,
    physics: { default: 'arcade', arcade: { gravity: { y: 1400 }, debug: false } },
    scene: [Start, Level2, GameOver, Win, WeaponUnlock],
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
};

new Phaser.Game(config);
