
//Stats for the characters
// Stats below are for Santa (Player)
// Alvin: character models and stats, added in his commit; Israel later renamed the file.
const SANTA_STATS = { hp: 100, damage: 15 };  

// Stats for enemies stats
// Wanted to create more than just one enemy for the game to be a little difficult

const ENEMY_TYPES = {
  agent:        { name: 'IRS Agent',        hp: 40,  damage: 10 },  //Basic enemy
  auditor:      { name: 'Auditor',          hp: 35,  damage: 8  },  //Weakest enemy
  collector:    { name: 'Tax Collector',    hp: 140, damage: 22 },  //Tanky enemy
  commissioner: { name: 'The Commissioner', hp: 600, damage: 25 },  //The boss
};

//----------------------------------------------------------------------------------
//Santa (Player)


// The player character. Extends Phaser's sprite so the game image of the player can move and collide in the game
// "Extends" allows the game image to move and bump into things
class Santa extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, 'santa'); // sets up sprite at the specified location to load santa

    // Puts Santa in the game
    scene.add.existing(this); // Santa shows up on screen
    scene.physics.add.existing(this); // Santa can move and collide
   
    this.maxHp = SANTA_STATS.hp;  // Sets max HP to 100
    this.hp = this.maxHp;         // current health, starts at full
    this.damage = SANTA_STATS.damage;
  }

  attack(enemy) {                         // Santa does damage to enemy and enemy responds with damage
    enemy.takeDamage(this.damage);
  }

  takeDamage(amount) {     //Takes damage, and when HP hits zero, player dies
    this.hp -= amount;
    if (this.hp <= 0) {
      this.hp = 0;        // if hp goes below 0, it resets to 0

      // When Santa dies, would show like the game over scene
      this.scene.events.emit('santa-dead');
      this.destroy();  //Removes santa from the game
    }
  }

  // Restores HP, but it's capped at 100 so it won't overheal
  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }
}

//-------------------------------------------------------------------------------
//Enemies


//Each enemy has its stats already at the top for organization purposes
//The stats come from ENEMY_TYPES by 'type'
class Enemy extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, type) {
    super(scene, x, y, 'enemy_' + type);  // picks image like 'enemy_agent'
   
    // Puts enemy in the game
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // If enemy type doesn't exist, crashes game
    const stats = ENEMY_TYPES[type];

    this.type = type;
    this.damage = stats.damage;      // How hard the enemy hits you
    this.maxHp = stats.hp;           // Start health
    this.hp = this.maxHp;            // Current health
  }

  // The damage the player takes depending on enemy type
  
  attack(santa) {
    santa.takeDamage(this.damage);
  }

  // The enemy loses health, and when it hits zero, it dies
  takeDamage(amount) {
    this.hp -= amount;
    if (this.hp <= 0) {   // if hp goes below 0, resets to 0

      //Send out a message that the enemy died, so the game can add points, drop loot, and tell the game which enemy died
      this.hp = 0;
      this.scene.events.emit('enemy-died', this);     
      this.destroy(); // removes enemy from game
    }
  }
}
