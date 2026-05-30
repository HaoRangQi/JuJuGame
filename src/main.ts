import Phaser from "phaser";
import "./style.css";
import { BootScene } from "./game/scenes/BootScene";
import { DriveScene } from "./game/scenes/DriveScene";
import { MenuScene } from "./game/scenes/MenuScene";
import { ResultsScene } from "./game/scenes/ResultsScene";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "app",
  backgroundColor: "#101010",
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight
  },
  render: {
    antialias: true,
    pixelArt: false
  },
  scene: [BootScene, MenuScene, DriveScene, ResultsScene]
};

new Phaser.Game(config);
