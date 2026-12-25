/** Short messages home, and what comes back. It is all made up: nothing is sent to anyone. */
export interface MessageHome {
  text: (name: string) => string;
  replies: readonly string[];
}

export const MESSAGES_HOME: readonly MessageHome[] = [
  {
    text: (name) => `${name} is full of beans today. Could you have a quiet word?`,
    replies: ['Full of beans? It was one banana. One!', 'Leave it with me. The biscuit tin has moved to a higher shelf.', 'Quiet word given. It took forty minutes. I got carried away.'],
  },
  {
    text: (name) => `${name} is very funny. The others are laughing instead of dancing.`,
    replies: ['Sorry, that comes from me. I was once asked to leave a library for humming.', 'I laughed too. Then I did my serious face. It needs work.', 'The cat has complained as well. We are holding a family meeting.'],
  },
  {
    text: (name) => `Could we have a little more dancing from ${name}, and a little less comedy?`,
    replies: ['Agreed. Dancing in class, comedy at teatime. We have shaken hands on it.', 'Message received. Grandma is on the case, and Grandma does not blink.', 'Promise made. The teddy who started it has promised too.'],
  },
];
