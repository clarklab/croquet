// Speaker, delivery, subtitle, optional two-shot action. Voice direction
// stays in the offline recording script and never appears in the captions.
export const scenes = {
  manor: [
    'The welcome committee',
    [
      [1, 'smug', 'I booked this lawn for a private lesson.'],
      [0, 'pleasantly', 'Excellent. Shall we start with losing?'],
      [1, 'indignant', 'I was told I’d get a professional!'],
      [0, 'dryly', 'You did. I’ve brought references.'],
      [1, 'confused', 'Where?'],
      [0, 'deadpan', 'There. Those little white arches.', 'indicate'],
    ],
  ],
  grove: [
    'The noise complaint',
    [
      [1, 'annoyed', 'Could you stop doing that when I swing?'],
      [0, 'curious', 'Doing what?'],
      [1, 'whining', 'Breathing like you know something.'],
      [0, 'inhales deeply', 'Ah.'],
      [1, 'frustrated', 'There! You just did it again!', 'flinch'],
      [0, 'dryly', 'I’ll have a word with my lungs.'],
    ],
  ],
  bay: [
    'The sponsorship deal',
    [
      [1, 'boastful', 'My sponsor pays me every time I get on camera.'],
      [0, 'skeptical', 'Do they pay extra for tears?'],
      [1, 'defensive', 'That was sunblock!'],
      [0, 'dryly', 'Preston, it was November.'],
      [1, 'whining', 'I have very sensitive eyes!', 'flinch'],
    ],
  ],
  scuffle: [
    'The incident',
    [
      [1, 'indignant', 'You hit my ball on purpose!'],
      [0, 'matter-of-fact', 'Good. I was worried it looked accidental.'],
      [1, 'angry', 'Right. Put ’em up!', 'square'],
      [0, 'amused', 'Are we really doing this?', 'square'],
      [1, 'panicked', 'Ow! Ow! Time out!', 'clash'],
      [0, 'incredulous', 'You punched your own hand.', 'recoil'],
      [1, 'whimpering', 'It’s my good one.', 'sulk'],
    ],
  ],
  slaps: [
    'The grudge match',
    [
      [0, 'annoyed', 'You’ve been asking for this all afternoon.'],
      [1, 'cocky', 'Oh, yeah? What are you gonna do about it?'],
      [0, 'deadpan', 'Hand slaps. Sudden death.', 'challenge'],
      [1, 'smug', 'You’re so slow, I could do this blindfo—', 'windup'],
      [1, 'yelps', 'Ow! You absolute bastard!', 'slap'],
      [0, 'polite', 'Would you like the other hand done?', 'inspect'],
      [1, 'sulking', 'I’d like to go home.', 'sulk'],
    ],
  ],
  dispute: [
    'The appeal',
    [
      [1, 'annoyed', 'That was out. I demand a line judge.'],
      [0, 'polite', 'Certainly. Which line?'],
      [1, 'exasperated', 'The one right there!', 'indicate'],
      [0, 'deadpan', 'Straight. Nicely painted. Nine out of ten.'],
      [1, 'whining', 'You’re absolutely unbearable.'],
    ],
  ],
  redWins: [
    'The handshake',
    [
      [0, 'warmly', 'Good game. Shake on it?', 'offer'],
      [1, 'suspicious', 'You’re going to pull your hand away.', 'offer'],
      [0, 'serious', 'Preston. I’m a grown man.', 'offer'],
      [1, 'exasperated', 'Oh, for the love of—', 'snub'],
      [0, 'smug', 'Lovely reflexes. Just a fraction late.'],
    ],
  ],
  blueWins: [
    'The victory speech',
    [
      [1, 'excited', 'I won! Oh my god, I actually beat you!'],
      [0, 'warmly', 'You did. I’m proud of you.'],
      [1, 'surprised', 'Really?'],
      [0, 'deadpan', 'No. But I’m proud of how convincing that was.'],
      [1, 'delighted', 'I’m making that my ringtone.', 'indicate'],
    ],
  ],
}

// Short interjections never take control away from the player.
export const quips = {
  opening: [
    [
      0,
      'confident',
      'Right. Let’s give the neighbours something to talk about.',
    ],
    [0, 'dryly', 'I’ve cancelled a meeting for this. You’re welcome.'],
    [0, 'confident', 'Clean shirt. Filthy short game.'],
    [0, 'wryly', 'Beautiful day to ruin a perfectly good walk.'],
  ],
  redHoop: [
    [0, 'dryly', 'I’ll put that through as an expense.'],
    [0, 'pleased', 'Straight through. No need to circulate minutes.'],
    [0, 'smug', 'I do love a short meeting.'],
    [0, 'confident', 'Exactly where I left the hole.'],
    [0, 'pleased', 'Oh, that was indecent.'],
    [0, 'chuckles', 'Even the grass applauded.'],
  ],
  envy: [
    [1, 'whining', 'Mine doesn’t go through like that!'],
    [1, 'sulky', 'Oh, brilliant. Shall I get you a parade?'],
    [1, 'annoyed', 'You’re so smug from behind.'],
    [1, 'exasperated', 'That hoop is bigger on your side!'],
  ],
  blueHoop: [
    [1, 'excited', 'Did you see that? Tell me you saw that!'],
    [1, 'smug', 'How’s that for a performance review?'],
    [1, 'delighted', 'Suck it, Thomas! Respectfully.'],
    [1, 'triumphant', 'I am an absolute nightmare in pastels!'],
    [0, 'dryly', 'There we are. Even a broken clock.'],
    [0, 'impressed', 'Well played. God, that hurt to say.'],
  ],
  redPost: [
    [0, 'deadpan', 'I believe that’s the doorbell.'],
    [0, 'wryly', 'We’ve made contact with the department.'],
    [0, 'sighs', 'That was the expensive bit.'],
    [0, 'dryly', 'A touch more centrally next time.'],
  ],
  bluePost: [
    [1, 'whiny', 'Who puts metal there?!'],
    [1, 'angry', 'That bloody thing moved!'],
    [0, 'dryly', 'Try the air between the posts.'],
    [0, 'amused', 'Lovely note. Can you play another?'],
  ],
  redHit: [
    [0, 'smug', 'I’ve moved you to a different office.'],
    [1, 'panicked', 'That’s my ball, you absolute psycho!'],
    [0, 'dryly', 'Nothing personal. Purely geographical.'],
    [1, 'whining', 'I was using that spot!'],
    [0, 'matter-of-fact', 'Your position’s been made redundant.'],
  ],
  blueHit: [
    [1, 'triumphant', 'Get off my lawn! Oh, that felt good.'],
    [0, 'amused', 'Somebody’s had their little yoghurt.'],
    [1, 'smug', 'Consider yourself managed!'],
    [0, 'dryly', 'There goes your Christmas bonus.'],
  ],
  redOut: [
    [0, 'deadpan', 'I’ve taken that offline.'],
    [0, 'wryly', 'That’s a very firm boundary. I respect it.'],
    [0, 'sighs', 'I appear to have booked the next lawn.'],
  ],
  blueOut: [
    [1, 'whining', 'That line needs to be further back!'],
    [0, 'dryly', 'Send a postcard when you get there.'],
    [1, 'frustrated', 'I hate the outdoors!'],
    [0, 'amused', 'You’ve found the exit. Very efficient.'],
  ],
  clearance: [
    [0, 'smug', 'Enjoy the commute.'],
    [1, 'whiny', 'I can’t even see the hoop from here!'],
    [0, 'matter-of-fact', 'I’ve arranged a transfer.'],
  ],
  helped: [
    [0, 'amused', 'Oh, how generous.'],
    [1, 'excited', 'You just scored for me! Do it again!'],
  ],
  helpBlue: [[0, 'deadpan', 'I’ve just assisted the opposition. Marvellous.']],
  helpRed: [[1, 'frustrated', 'No! That was supposed to be sabotage!']],
  redShort: [
    [0, 'deadpan', 'That was a practice swing. The ball got involved.'],
    [0, 'dryly', 'I’ve seen faster progress in procurement.'],
    [0, 'amused', 'Just checking it’s still round.'],
  ],
  taunt: [
    [1, 'annoyed', 'Are you letting the grass grow first?'],
    [1, 'whining', 'Could you miss a little quicker?'],
    [0, 'dryly', 'Take your time. I’ve only got the one life.'],
    [0, 'amused', 'Would a written invitation help?'],
    [1, 'smug', 'Want me to draw you a little arrow?'],
    [0, 'smug', 'I admire the confidence. Less so the evidence.'],
  ],
  retort: [
    [1, 'whining', 'I’m trying to concentrate!'],
    [1, 'defensive', 'My mum thinks I’m very good.'],
    [1, 'annoyed', 'Oh, shut up, Thomas!'],
    [1, 'nervous', 'I’m not nervous. You’re nervous.'],
  ],
  approach: [
    [0, 'confident', 'That’ll do nicely.'],
    [0, 'quietly', 'Just leave it there. Perfect.'],
    [0, 'pleased', 'Now we’ve got an angle.'],
  ],
  blueMiss: [
    [0, 'dryly', 'A brave interpretation of straight.'],
    [1, 'defensive', 'My sleeve caught the wind.'],
    [1, 'whining', 'You were looking at me!'],
    [0, 'amused', 'Did you keep the receipt for those lessons?'],
  ],
  soloWin: [
    [0, 'pleased', 'That’s the lot. Lunch?'],
    [0, 'satisfied', 'Splendid. I’ll be in the bar.'],
    [0, 'dryly', 'Let’s call that a very productive afternoon.'],
  ],
  redWin: [
    [0, 'smug', 'Meeting adjourned.'],
    [1, 'frustrated', 'Best of three! Best of five! Whatever!'],
  ],
  blueWin: [
    [1, 'delighted', 'I’m calling my mum!'],
    [0, 'deadpan', 'I’ll be deleting the footage.'],
  ],
}
export const takeId = (group, i) => group + '-' + (i + 1)
