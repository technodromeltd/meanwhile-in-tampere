// A stand-in until the game is written.
export function make({ finish, act, ui }) {
  return {
    begin() {
      ui.say('Kyykkä with students')
    },
    update() {
      if (act.tap) finish({ stars: 2, score: 2, lines: ['Stand-in'] })
    },
    end() {}
  }
}
