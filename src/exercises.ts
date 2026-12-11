import { applicationExercises } from "./application-exercises.js";

export type Language = "ts" | "js";

export interface Exercise {
  id: string;
  title: string;
  category: string;
  difficulty: "Easy" | "Medium";
  description: string;
  constraints: string;
  examples: readonly { input: string; output: string }[];
  hint: string;
  starter: Record<Language, string>;
  solution: Record<Language, string>;
  tests: readonly { name: string; expression: string; expected: unknown }[];
}

export const exercises: readonly Exercise[] = [
  {
    id: "fizzbuzz",
    title: "FizzBuzz",
    category: "Fundamentals",
    difficulty: "Easy",
    description:
      "Write fizzBuzz(n). Return one string for each integer from 1 through n. Multiples of 3 become Fizz, multiples of 5 become Buzz, and multiples of both become FizzBuzz. Convert every other integer to its decimal string.",
    constraints: "n is an integer from 0 through 10,000. Aim for O(n) time.",
    examples: [
      { input: "fizzBuzz(5)", output: '["1", "2", "Fizz", "4", "Buzz"]' },
      { input: "fizzBuzz(0)", output: "[]" },
    ],
    hint: "Handle multiples of both divisors before either individual divisor.",
    starter: {
      ts: `function fizzBuzz(n: number): string[] {
  // TODO: Fill the output for 1 through n.
  return [];
}

console.log(fizzBuzz(5));`,
      js: `function fizzBuzz(n) {
    // TODO: Fill the output for 1 through n.
    return [];
}
console.log(fizzBuzz(5));`,
    },
    solution: {
      ts: `function fizzBuzz(n: number): string[] {
  const labels: string[] = [];
  for (let value = 1; value <= n; value++) {
    if (value % 15 === 0) labels.push("FizzBuzz");
    else if (value % 3 === 0) labels.push("Fizz");
    else if (value % 5 === 0) labels.push("Buzz");
    else labels.push(String(value));
  }
  return labels;
}

console.log(fizzBuzz(5));`,
      js: `function fizzBuzz(n) {
    const labels = [];
    for (let value = 1; value <= n; value++) {
        if (value % 15 === 0)
            labels.push("FizzBuzz");
        else if (value % 3 === 0)
            labels.push("Fizz");
        else if (value % 5 === 0)
            labels.push("Buzz");
        else
            labels.push(String(value));
    }
    return labels;
}
console.log(fizzBuzz(5));`,
    },
    tests: [
      {
        name: "Empty range",
        expression: "fizzBuzz(0)",
        expected: [],
      },
      {
        name: "Single value",
        expression: "fizzBuzz(1)",
        expected: ["1"],
      },
      {
        name: "Both divisors",
        expression: "fizzBuzz(5)",
        expected: ["1", "2", "Fizz", "4", "Buzz"],
      },
      {
        name: "Fifteen is FizzBuzz",
        expression: "fizzBuzz(16).slice(13)",
        expected: ["14", "FizzBuzz", "16"],
      },
      {
        name: "Two full cycles",
        expression: "fizzBuzz(30).filter(label => label === 'FizzBuzz').length",
        expected: 2,
      },
    ],
  },
  {
    id: "reverse-string",
    title: "Reverse a string",
    category: "Fundamentals",
    difficulty: "Easy",
    description:
      "Write reverseString(text) to reverse Unicode code points. For example, a single emoji such as 🐶 stays intact when its position changes.",
    constraints:
      "Input is any string. Reverse individual code points. Combining marks and multi-code-point graphemes do not need special handling.",
    examples: [
      { input: 'reverseString("hello")', output: '"olleh"' },
      { input: 'reverseString("A🐶B")', output: '"B🐶A"' },
    ],
    hint: "Array.from(text) or a for...of loop iterates over Unicode code points.",
    starter: {
      ts: `function reverseString(text: string): string {
  // TODO: Reverse the code points.
  return text;
}

console.log(reverseString("A🐶B"));`,
      js: `function reverseString(text) {
    // TODO: Reverse the code points.
    return text;
}
console.log(reverseString("A🐶B"));`,
    },
    solution: {
      ts: `function reverseString(text: string): string {
  return Array.from(text).reverse().join("");
}

console.log(reverseString("A🐶B"));`,
      js: `function reverseString(text) {
    return Array.from(text).reverse().join("");
}
console.log(reverseString("A🐶B"));`,
    },
    tests: [
      {
        name: "Empty input",
        expression: "reverseString('')",
        expected: "",
      },
      {
        name: "ASCII",
        expression: "reverseString('hello')",
        expected: "olleh",
      },
      {
        name: "Astral character",
        expression: "reverseString('A🐶B')",
        expected: "B🐶A",
      },
      {
        name: "Preserve spaces and punctuation",
        expression: "reverseString(' hi!')",
        expected: "!ih ",
      },
      {
        name: "Two emoji",
        expression: "reverseString('😺🐶')",
        expected: "🐶😺",
      },
    ],
  },
  {
    id: "valid-palindrome",
    title: "Valid palindrome",
    category: "Strings & maps",
    difficulty: "Easy",
    description:
      "Write isPalindrome(text). Ignore punctuation, whitespace, and case. Compare only ASCII letters A through Z and digits 0 through 9.",
    constraints:
      "An empty filtered string counts as a palindrome. Aim for O(n) time. As a follow-up, use O(1) auxiliary space.",
    examples: [
      {
        input: 'isPalindrome("A man, a plan, a canal: Panama!")',
        output: "true",
      },
      { input: 'isPalindrome("a2")', output: "false" },
    ],
    hint: "Walk from both ends. Advance past ignored characters before comparing the next pair.",
    starter: {
      ts: `function isPalindrome(text: string): boolean {
  // TODO: Compare the significant characters.
  return false;
}

console.log(isPalindrome("Race car!"));`,
      js: `function isPalindrome(text) {
    // TODO: Compare the significant characters.
    return false;
}
console.log(isPalindrome("Race car!"));`,
    },
    solution: {
      ts: `function isPalindrome(text: string): boolean {
  let left = 0;
  let right = text.length - 1;
  const significant = /[A-Za-z0-9]/;
  while (left < right) {
    if (!significant.test(text.charAt(left))) { left++; continue; }
    if (!significant.test(text.charAt(right))) { right--; continue; }
    if (text.charAt(left).toLowerCase() !== text.charAt(right).toLowerCase()) return false;
    left++;
    right--;
  }
  return true;
}

console.log(isPalindrome("Race car!"));`,
      js: `function isPalindrome(text) {
    let left = 0;
    let right = text.length - 1;
    const significant = /[A-Za-z0-9]/;
    while (left < right) {
        if (!significant.test(text.charAt(left))) {
            left++;
            continue;
        }
        if (!significant.test(text.charAt(right))) {
            right--;
            continue;
        }
        if (text.charAt(left).toLowerCase() !== text.charAt(right).toLowerCase())
            return false;
        left++;
        right--;
    }
    return true;
}
console.log(isPalindrome("Race car!"));`,
    },
    tests: [
      {
        name: "Sentence",
        expression: "isPalindrome('A man, a plan, a canal: Panama!')",
        expected: true,
      },
      {
        name: "Unequal letters",
        expression: "isPalindrome('race a car')",
        expected: false,
      },
      {
        name: "Ignore all punctuation",
        expression: "isPalindrome('! ?')",
        expected: true,
      },
      {
        name: "Digits matter",
        expression: "isPalindrome('0P')",
        expected: false,
      },
      {
        name: "Empty",
        expression: "isPalindrome('')",
        expected: true,
      },
    ],
  },
  {
    id: "character-frequency",
    title: "Character frequency",
    category: "Strings & maps",
    difficulty: "Easy",
    description:
      "Write charFrequency(text) to count each Unicode code point, including spaces and punctuation. Return an object mapping each distinct character to its count.",
    constraints:
      "Matching is case-sensitive. Object property order is irrelevant. Aim for O(n) time.",
    examples: [
      { input: 'charFrequency("aab!")', output: '{"a":2, "b":1, "!":1}' },
      { input: 'charFrequency("")', output: "{}" },
    ],
    hint: "Iterate with for...of. Look up the previous count and use a default when a character first appears.",
    starter: {
      ts: `function charFrequency(text: string): Record<string, number> {
  // TODO: Count every code point.
  return {};
}

console.log(charFrequency("hi hi!"));`,
      js: `function charFrequency(text) {
    // TODO: Count every code point.
    return {};
}
console.log(charFrequency("hi hi!"));`,
    },
    solution: {
      ts: `function charFrequency(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const char of text) counts[char] = (counts[char] ?? 0) + 1;
  return counts;
}

console.log(charFrequency("hi hi!"));`,
      js: `function charFrequency(text) {
    const counts = {};
    for (const char of text)
        counts[char] = (counts[char] ?? 0) + 1;
    return counts;
}
console.log(charFrequency("hi hi!"));`,
    },
    tests: [
      {
        name: "Empty",
        expression: "charFrequency('')",
        expected: {},
      },
      {
        name: "Repeated letters",
        expression: "charFrequency('banana')",
        expected: { b: 1, a: 3, n: 2 },
      },
      {
        name: "Case and whitespace",
        expression: "charFrequency('Aa A')",
        expected: { A: 2, a: 1, " ": 1 },
      },
      {
        name: "Count whole emoji",
        expression: "charFrequency('🐶!🐶')",
        expected: { "🐶": 2, "!": 1 },
      },
      {
        name: "Digits",
        expression: "charFrequency('221')",
        expected: { "1": 1, "2": 2 },
      },
    ],
  },
  {
    id: "two-sum",
    title: "Two Sum",
    category: "Strings & maps",
    difficulty: "Easy",
    description:
      "Write twoSum(nums, target) to return two different zero-based indices whose values sum to target. Return null if no pair exists. Supply the smaller index first.",
    constraints:
      "Scan the right index from left to right. If several pairs exist, choose the smallest right index, then the smallest left index. Aim for expected O(n) time.",
    examples: [
      { input: "twoSum([2, 7, 11, 15], 9)", output: "[0, 1]" },
      { input: "twoSum([3], 6)", output: "null" },
    ],
    hint: "Before storing the current index, check the map for its complement. Keep the first index for each value.",
    starter: {
      ts: `function twoSum(nums: number[], target: number): [number, number] | null {
  // TODO: Track previously seen numbers.
  return null;
}

console.log(twoSum([2, 7, 11], 9));`,
      js: `function twoSum(nums, target) {
    // TODO: Track previously seen numbers.
    return null;
}
console.log(twoSum([2, 7, 11], 9));`,
    },
    solution: {
      ts: `function twoSum(nums: number[], target: number): [number, number] | null {
  const firstIndex = new Map<number, number>();
  for (const [right, value] of nums.entries()) {
    const left = firstIndex.get(target - value);
    if (left !== undefined) return [left, right];
    if (!firstIndex.has(value)) firstIndex.set(value, right);
  }
  return null;
}

console.log(twoSum([2, 7, 11], 9));`,
      js: `function twoSum(nums, target) {
    const firstIndex = new Map();
    for (const [right, value] of nums.entries()) {
        const left = firstIndex.get(target - value);
        if (left !== undefined)
            return [left, right];
        if (!firstIndex.has(value))
            firstIndex.set(value, right);
    }
    return null;
}
console.log(twoSum([2, 7, 11], 9));`,
    },
    tests: [
      {
        name: "Standard pair",
        expression: "twoSum([2,7,11,15],9)",
        expected: [0, 1],
      },
      {
        name: "Separate equal values",
        expression: "twoSum([3,3],6)",
        expected: [0, 1],
      },
      {
        name: "Never reuse a single index",
        expression: "twoSum([3],6)",
        expected: null,
      },
      {
        name: "Earliest left on a tie",
        expression: "twoSum([1,1,4,4],5)",
        expected: [0, 2],
      },
      {
        name: "Earlier right wins",
        expression: "twoSum([-4,0,2,3,6],2)",
        expected: [1, 2],
      },
      {
        name: "No match",
        expression: "twoSum([],0)",
        expected: null,
      },
    ],
  },
  {
    id: "bubble-sort",
    title: "Bubble sort",
    category: "Sorting & search",
    difficulty: "Easy",
    description:
      "Write bubbleSort(nums). Return a new array sorted in ascending numeric order by repeatedly swapping adjacent values that are out of order. Leave the input unchanged.",
    constraints:
      "Implement bubble sort without a built-in sort. Target O(n²) worst-case time. Stop early when a full pass makes no swaps.",
    examples: [
      { input: "bubbleSort([4, 2, 4, -1])", output: "[-1, 2, 4, 4]" },
      { input: "bubbleSort([])", output: "[]" },
    ],
    hint: "After one left-to-right pass, the largest unsorted item is in its final position.",
    starter: {
      ts: `function bubbleSort(nums: number[]): number[] {
  // TODO: Sort a copy using adjacent swaps.
  return [...nums];
}

console.log(bubbleSort([4, 1, 3, 2]));`,
      js: `function bubbleSort(nums) {
    // TODO: Sort a copy using adjacent swaps.
    return [...nums];
}
console.log(bubbleSort([4, 1, 3, 2]));`,
    },
    solution: {
      ts: `function bubbleSort(nums: number[]): number[] {
  const sorted = [...nums];
  for (let end = sorted.length - 1; end > 0; end--) {
    let swapped = false;
    for (let index = 0; index < end; index++) {
      if (sorted[index]! > sorted[index + 1]!) {
        [sorted[index], sorted[index + 1]] = [sorted[index + 1]!, sorted[index]!];
        swapped = true;
      }
    }
    if (!swapped) break;
  }
  return sorted;
}

console.log(bubbleSort([4, 1, 3, 2]));`,
      js: `function bubbleSort(nums) {
    const sorted = [...nums];
    for (let end = sorted.length - 1; end > 0; end--) {
        let swapped = false;
        for (let index = 0; index < end; index++) {
            if (sorted[index] > sorted[index + 1]) {
                [sorted[index], sorted[index + 1]] = [sorted[index + 1], sorted[index]];
                swapped = true;
            }
        }
        if (!swapped)
            break;
    }
    return sorted;
}
console.log(bubbleSort([4, 1, 3, 2]));`,
    },
    tests: [
      {
        name: "Empty",
        expression: "bubbleSort([])",
        expected: [],
      },
      {
        name: "Numeric order",
        expression: "bubbleSort([10,2,1])",
        expected: [1, 2, 10],
      },
      {
        name: "Negatives and duplicates",
        expression: "bubbleSort([3,-1,0,3,-4])",
        expected: [-4, -1, 0, 3, 3],
      },
      {
        name: "Reverse sorted",
        expression: "bubbleSort([5,4,3,2,1])",
        expected: [1, 2, 3, 4, 5],
      },
      {
        name: "Returns a new array",
        expression:
          "(() => { const a = [2,1]; const b = bubbleSort(a); return [a,b,a !== b]; })()",
        expected: [[2, 1], [1, 2], true],
      },
      {
        name: "Already sorted",
        expression: "bubbleSort([1,2,3])",
        expected: [1, 2, 3],
      },
    ],
  },
  {
    id: "binary-search",
    title: "Binary search",
    category: "Sorting & search",
    difficulty: "Easy",
    description:
      "Write binarySearch(sorted, target). Return the first zero-based index containing target, or -1 if it is missing.",
    constraints:
      "Input is sorted in ascending order and may contain duplicates. Use O(log n) time and O(1) auxiliary space.",
    examples: [
      { input: "binarySearch([1, 3, 3, 8], 3)", output: "1" },
      { input: "binarySearch([2, 7], 5)", output: "-1" },
    ],
    hint: "Search for the first value greater than or equal to target using a half-open interval. Check equality after the search.",
    starter: {
      ts: `function binarySearch(sorted: number[], target: number): number {
  // TODO: Narrow the candidate interval.
  return -1;
}

console.log(binarySearch([1, 3, 3, 8], 3));`,
      js: `function binarySearch(sorted, target) {
    // TODO: Narrow the candidate interval.
    return -1;
}
console.log(binarySearch([1, 3, 3, 8], 3));`,
    },
    solution: {
      ts: `function binarySearch(sorted: number[], target: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (sorted[mid]! < target) lo = mid + 1;
    else hi = mid;
  }
  return lo < sorted.length && sorted[lo] === target ? lo : -1;
}

console.log(binarySearch([1, 3, 3, 8], 3));`,
      js: `function binarySearch(sorted, target) {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
        const mid = lo + Math.floor((hi - lo) / 2);
        if (sorted[mid] < target)
            lo = mid + 1;
        else
            hi = mid;
    }
    return lo < sorted.length && sorted[lo] === target ? lo : -1;
}
console.log(binarySearch([1, 3, 3, 8], 3));`,
    },
    tests: [
      {
        name: "First repeated match",
        expression: "binarySearch([1,3,3,8],3)",
        expected: 1,
      },
      {
        name: "Empty",
        expression: "binarySearch([],4)",
        expected: -1,
      },
      {
        name: "First element",
        expression: "binarySearch([-8,1,7],-8)",
        expected: 0,
      },
      {
        name: "Last element",
        expression: "binarySearch([-8,1,7],7)",
        expected: 2,
      },
      {
        name: "Between values",
        expression: "binarySearch([-8,1,7],2)",
        expected: -1,
      },
      {
        name: "Above range",
        expression: "binarySearch([3],4)",
        expected: -1,
      },
    ],
  },
  {
    id: "merge-sort",
    title: "Merge sort",
    category: "Sorting & search",
    difficulty: "Medium",
    description:
      "Write mergeSort(nums). Split the input into smaller runs, sort each run, and merge them. Return a new ascending numeric array and preserve the input.",
    constraints:
      "Implement merge sort without a built-in sort. Target O(n log n) time. When equal values meet during a merge, take the left value first.",
    examples: [
      { input: "mergeSort([4, 1, 3, 2])", output: "[1, 2, 3, 4]" },
      { input: "mergeSort([5])", output: "[5]" },
    ],
    hint: "Two cursor indices let you merge sorted runs in linear time. Repeated array.shift() can make a merge quadratic.",
    starter: {
      ts: `function mergeSort(nums: number[]): number[] {
  // TODO: Split, recursively sort, then merge.
  return [...nums];
}

console.log(mergeSort([4, 1, 3, 2]));`,
      js: `function mergeSort(nums) {
    // TODO: Split, recursively sort, then merge.
    return [...nums];
}
console.log(mergeSort([4, 1, 3, 2]));`,
    },
    solution: {
      ts: `function mergeSort(nums: number[]): number[] {
  if (nums.length <= 1) return [...nums];
  const mid = Math.floor(nums.length / 2);
  const left = mergeSort(nums.slice(0, mid));
  const right = mergeSort(nums.slice(mid));
  const result: number[] = [];
  let a = 0;
  let b = 0;
  while (a < left.length && b < right.length) {
    if (left[a]! <= right[b]!) result.push(left[a++]!);
    else result.push(right[b++]!);
  }
  return result.concat(left.slice(a), right.slice(b));
}

console.log(mergeSort([4, 1, 3, 2]));`,
      js: `function mergeSort(nums) {
    if (nums.length <= 1)
        return [...nums];
    const mid = Math.floor(nums.length / 2);
    const left = mergeSort(nums.slice(0, mid));
    const right = mergeSort(nums.slice(mid));
    const result = [];
    let a = 0;
    let b = 0;
    while (a < left.length && b < right.length) {
        if (left[a] <= right[b])
            result.push(left[a++]);
        else
            result.push(right[b++]);
    }
    return result.concat(left.slice(a), right.slice(b));
}
console.log(mergeSort([4, 1, 3, 2]));`,
    },
    tests: [
      {
        name: "Empty",
        expression: "mergeSort([])",
        expected: [],
      },
      {
        name: "Singleton is copied",
        expression: "(() => { const a = [9]; return mergeSort(a) !== a; })()",
        expected: true,
      },
      {
        name: "Odd length and repeats",
        expression: "mergeSort([5,3,3,-2,1])",
        expected: [-2, 1, 3, 3, 5],
      },
      {
        name: "Numeric ordering",
        expression: "mergeSort([100,2,20,3])",
        expected: [2, 3, 20, 100],
      },
      {
        name: "Input stays intact",
        expression:
          "(() => { const a = [3,1,2]; const b = mergeSort(a); return [a,b]; })()",
        expected: [
          [3, 1, 2],
          [1, 2, 3],
        ],
      },
    ],
  },
  {
    id: "valid-parentheses",
    title: "Valid parentheses",
    category: "Stacks & recursion",
    difficulty: "Easy",
    description:
      "Write validParentheses(text). Check whether parentheses, square brackets, and braces are balanced and close in the correct order.",
    constraints:
      "Input contains only the six bracket characters. The empty string is valid. Aim for O(n) time.",
    examples: [
      { input: 'validParentheses("([]{})")', output: "true" },
      { input: 'validParentheses("([)]")', output: "false" },
    ],
    hint: "Push the expected closing character for each opening character. A closing bracket must match the most recent expectation.",
    starter: {
      ts: `function validParentheses(text: string): boolean {
  // TODO: Track unmatched opening brackets.
  return false;
}

console.log(validParentheses("([]{})"));`,
      js: `function validParentheses(text) {
    // TODO: Track unmatched opening brackets.
    return false;
}
console.log(validParentheses("([]{})"));`,
    },
    solution: {
      ts: `function validParentheses(text: string): boolean {
  const expected: string[] = [];
  const close: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  for (const char of text) {
    const partner = close[char];
    if (partner !== undefined) expected.push(partner);
    else if (expected.pop() !== char) return false;
  }
  return expected.length === 0;
}

console.log(validParentheses("([]{})"));`,
      js: `function validParentheses(text) {
    const expected = [];
    const close = { "(": ")", "[": "]", "{": "}" };
    for (const char of text) {
        const partner = close[char];
        if (partner !== undefined)
            expected.push(partner);
        else if (expected.pop() !== char)
            return false;
    }
    return expected.length === 0;
}
console.log(validParentheses("([]{})"));`,
    },
    tests: [
      {
        name: "Nested brackets",
        expression: "validParentheses('([]{})')",
        expected: true,
      },
      {
        name: "Crossed pairs",
        expression: "validParentheses('([)]')",
        expected: false,
      },
      {
        name: "Leading close",
        expression: "validParentheses(')(')",
        expected: false,
      },
      {
        name: "Unclosed opener",
        expression: "validParentheses('(()')",
        expected: false,
      },
      {
        name: "Adjacent pairs",
        expression: "validParentheses('()[]{}')",
        expected: true,
      },
      {
        name: "Empty",
        expression: "validParentheses('')",
        expected: true,
      },
    ],
  },
  {
    id: "group-anagrams",
    title: "Group anagrams",
    category: "Strings & maps",
    difficulty: "Medium",
    description:
      "Write groupAnagrams(words) to collect words that contain identical letter counts. Keep the original word order within each group and order groups by their first appearance in the input.",
    constraints:
      "Each word contains only lowercase ASCII letters. Duplicates and empty strings are allowed and must be kept.",
    examples: [
      {
        input: 'groupAnagrams(["eat","tea","tan","ate","nat","bat"])',
        output: '[["eat","tea","ate"],["tan","nat"],["bat"]]',
      },
      { input: 'groupAnagrams(["",""])', output: '[["",""]]' },
    ],
    hint: "Build a signature shared only by anagrams, then use an insertion-ordered Map to collect each group.",
    starter: {
      ts: `function groupAnagrams(words: string[]): string[][] {
  // TODO: Group by each word’s canonical signature.
  return [];
}

console.log(groupAnagrams(["tea", "bat", "eat"]));`,
      js: `function groupAnagrams(words) {
    // TODO: Group by each word’s canonical signature.
    return [];
}
console.log(groupAnagrams(["tea", "bat", "eat"]));`,
    },
    solution: {
      ts: `function groupAnagrams(words: string[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const word of words) {
    const key = [...word].sort().join("");
    const existing = groups.get(key);
    if (existing) existing.push(word);
    else groups.set(key, [word]);
  }
  return [...groups.values()];
}

console.log(groupAnagrams(["tea", "bat", "eat"]));`,
      js: `function groupAnagrams(words) {
    const groups = new Map();
    for (const word of words) {
        const key = [...word].sort().join("");
        const existing = groups.get(key);
        if (existing)
            existing.push(word);
        else
            groups.set(key, [word]);
    }
    return [...groups.values()];
}
console.log(groupAnagrams(["tea", "bat", "eat"]));`,
    },
    tests: [
      {
        name: "Common groups",
        expression: "groupAnagrams(['eat','tea','tan','ate','nat','bat'])",
        expected: [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]],
      },
      {
        name: "Empty collection",
        expression: "groupAnagrams([])",
        expected: [],
      },
      {
        name: "Empty words and duplicates",
        expression: "groupAnagrams(['','x','','x'])",
        expected: [
          ["", ""],
          ["x", "x"],
        ],
      },
      {
        name: "Counts matter",
        expression: "groupAnagrams(['ab','abb','bab','ba'])",
        expected: [
          ["ab", "ba"],
          ["abb", "bab"],
        ],
      },
      {
        name: "First group appearance",
        expression: "groupAnagrams(['y','x','y'])",
        expected: [["y", "y"], ["x"]],
      },
    ],
  },
  {
    id: "flatten-arrays",
    title: "Flatten nested arrays",
    category: "Stacks & recursion",
    difficulty: "Medium",
    description:
      "Write flattenNumbers(input). Flatten arbitrarily nested arrays of numbers into one array, visiting each number in left-to-right order.",
    constraints:
      "Only numbers and dense arrays occur. Empty nested arrays contribute nothing. Avoid Array.flat. Handle a nesting depth of 5,000 using an explicit stack.",
    examples: [
      { input: "flattenNumbers([1, [2, [3]], [], 4])", output: "[1, 2, 3, 4]" },
      { input: "flattenNumbers([[[]]])", output: "[]" },
    ],
    hint: "With a last-in, first-out stack, push children in reverse order to visit them from left to right.",
    starter: {
      ts: `type NestedNumber = number | NestedNumber[];

function flattenNumbers(input: NestedNumber[]): number[] {
  // TODO: Visit each value without recursive calls.
  return [];
}

console.log(flattenNumbers([1, [2, [3]], 4]));`,
      js: `function flattenNumbers(input) {
    // TODO: Visit each value without recursive calls.
    return [];
}
console.log(flattenNumbers([1, [2, [3]], 4]));`,
    },
    solution: {
      ts: `type NestedNumber = number | NestedNumber[];

function flattenNumbers(input: NestedNumber[]): number[] {
  const result: number[] = [];
  const stack = [...input].reverse();
  while (stack.length > 0) {
    const item = stack.pop()!;
    if (Array.isArray(item)) {
      for (let i = item.length - 1; i >= 0; i--) stack.push(item[i]!);
    } else result.push(item);
  }
  return result;
}

console.log(flattenNumbers([1, [2, [3]], 4]));`,
      js: `function flattenNumbers(input) {
    const result = [];
    const stack = [...input].reverse();
    while (stack.length > 0) {
        const item = stack.pop();
        if (Array.isArray(item)) {
            for (let i = item.length - 1; i >= 0; i--)
                stack.push(item[i]);
        }
        else
            result.push(item);
    }
    return result;
}
console.log(flattenNumbers([1, [2, [3]], 4]));`,
    },
    tests: [
      {
        name: "Mixed levels",
        expression: "flattenNumbers([1,[2,[3]],[],4])",
        expected: [1, 2, 3, 4],
      },
      {
        name: "Empty nested arrays",
        expression: "flattenNumbers([[[]],[]])",
        expected: [],
      },
      {
        name: "Preserve order and zero",
        expression: "flattenNumbers([[0,-1],[3,3],4])",
        expected: [0, -1, 3, 3, 4],
      },
      {
        name: "Deep nesting",
        expression:
          "(() => { let item = 7; for (let i = 0; i < 5000; i++) item = [item]; return flattenNumbers([item]); })()",
        expected: [7],
      },
      {
        name: "Input stays intact",
        expression:
          "(() => { const a = [1,[2,3]]; flattenNumbers(a); return a; })()",
        expected: [1, [2, 3]],
      },
    ],
  },
  {
    id: "lru-cache",
    title: "LRU cache",
    category: "Data structures",
    difficulty: "Medium",
    description:
      "Implement an LRUCache with numeric keys and values. get(key) returns the stored value, or -1 for a miss. put(key, value) inserts or updates a key. A get hit or put makes that key most recent; at capacity, evict the least recently used key.",
    constraints:
      "Capacity is a nonnegative integer. A cache of capacity zero never retains entries. Aim for expected O(1) per operation and O(capacity) storage.",
    examples: [
      {
        input:
          "put(1, 10), put(2, 20), get(1), put(3, 30), get(2) at capacity 2",
        output: "get returns 10, then -1",
      },
      { input: "put(1, 4), put(1, 5), get(1) at capacity 1", output: "5" },
    ],
    hint: "A Map keeps insertion order. Delete and reinsert a refreshed key to move it to the end. The first key is the eviction candidate.",
    starter: {
      ts: `class LRUCache {
  constructor(capacity: number) {
    // TODO: Store capacity and initialize your cache.
  }
  get(key: number): number {
    return -1;
  }
  put(key: number, value: number): void {
    // TODO: Insert or update, then evict if needed.
  }
}

const sampleCache = new LRUCache(2);
sampleCache.put(1, 42);
console.log(sampleCache.get(1));`,
      js: `class LRUCache {
    constructor(capacity) {
        // TODO: Store capacity and initialize your cache.
    }
    get(key) {
        return -1;
    }
    put(key, value) {
        // TODO: Insert or update, then evict if needed.
    }
}
const sampleCache = new LRUCache(2);
sampleCache.put(1, 42);
console.log(sampleCache.get(1));`,
    },
    solution: {
      ts: `class LRUCache {
  private readonly capacity: number;
  private readonly entries = new Map<number, number>();

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  get(key: number): number {
    const value = this.entries.get(key);
    if (value === undefined) return -1;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  put(key: number, value: number): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    if (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) this.entries.delete(oldest.value);
    }
  }
}

const sampleCache = new LRUCache(2);
sampleCache.put(1, 42);
console.log(sampleCache.get(1));`,
      js: `class LRUCache {
    capacity;
    entries = new Map();
    constructor(capacity) {
        this.capacity = capacity;
    }
    get(key) {
        const value = this.entries.get(key);
        if (value === undefined)
            return -1;
        this.entries.delete(key);
        this.entries.set(key, value);
        return value;
    }
    put(key, value) {
        this.entries.delete(key);
        this.entries.set(key, value);
        if (this.entries.size > this.capacity) {
            const oldest = this.entries.keys().next();
            if (!oldest.done)
                this.entries.delete(oldest.value);
        }
    }
}
const sampleCache = new LRUCache(2);
sampleCache.put(1, 42);
console.log(sampleCache.get(1));`,
    },
    tests: [
      {
        name: "Hit and miss",
        expression:
          "(() => { const c = new LRUCache(1); c.put(1,7); return [c.get(1),c.get(2)]; })()",
        expected: [7, -1],
      },
      {
        name: "Read refreshes recency",
        expression:
          "(() => { const c = new LRUCache(2); c.put(1,1); c.put(2,2); c.get(1); c.put(3,3); return [c.get(1),c.get(2),c.get(3)]; })()",
        expected: [1, -1, 3],
      },
      {
        name: "Write refreshes recency",
        expression:
          "(() => { const c = new LRUCache(2); c.put(1,1); c.put(2,2); c.put(1,8); c.put(3,3); return [c.get(1),c.get(2),c.get(3)]; })()",
        expected: [8, -1, 3],
      },
      {
        name: "Zero capacity",
        expression:
          "(() => { const c = new LRUCache(0); c.put(1,9); return c.get(1); })()",
        expected: -1,
      },
      {
        name: "Zero value is a hit",
        expression:
          "(() => { const c = new LRUCache(2); c.put(1,0); c.put(2,4); c.get(1); c.put(3,6); return [c.get(1),c.get(2)]; })()",
        expected: [0, -1],
      },
    ],
  },
  {
    id: "url-normalization",
    title: "URL normalization",
    category: "Web data",
    difficulty: "Medium",
    description:
      "Write normalizeUrl(raw) to form a crawl key for an absolute HTTP or HTTPS URL. Use WHATWG URL parsing, clear the fragment, and remove query parameters whose names start with utm_ (case-insensitive). Return null for parse failures, other protocols, or embedded credentials.",
    constraints:
      "Keep path case, trailing slash, and the order and duplicates of retained query parameters. For the query, use URLSearchParams serialization (spaces become +). The URL parser normalizes host casing, default ports, and dot segments. Perform no network requests.",
    examples: [
      {
        input:
          'normalizeUrl("HTTPS://Example.com:443/a/../B?utm_source=x&x=2#top")',
        output: '"https://example.com/B?x=2"',
      },
      { input: 'normalizeUrl("/relative")', output: "null" },
    ],
    hint: "Parse once using new URL(raw). Build a fresh URLSearchParams with only the pairs you want to retain, then assign its string to search.",
    starter: {
      ts: `function normalizeUrl(raw: string): string | null {
  // TODO: Parse and normalize the URL locally.
  return null;
}

console.log(normalizeUrl("HTTPS://Example.com:443/a?utm_source=x&q=hi#top"));`,
      js: `function normalizeUrl(raw) {
    // TODO: Parse and normalize the URL locally.
    return null;
}
console.log(normalizeUrl("HTTPS://Example.com:443/a?utm_source=x&q=hi#top"));`,
    },
    solution: {
      ts: `function normalizeUrl(raw: string): string | null {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (!key.toLowerCase().startsWith("utm_")) kept.append(key, value);
  }
  url.search = kept.toString();
  url.hash = "";
  return url.href;
}

console.log(normalizeUrl("HTTPS://Example.com:443/a?utm_source=x&q=hi#top"));`,
      js: `function normalizeUrl(raw) {
    let url;
    try {
        url = new URL(raw);
    }
    catch {
        return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:")
        return null;
    if (url.username || url.password)
        return null;
    const kept = new URLSearchParams();
    for (const [key, value] of url.searchParams) {
        if (!key.toLowerCase().startsWith("utm_"))
            kept.append(key, value);
    }
    url.search = kept.toString();
    url.hash = "";
    return url.href;
}
console.log(normalizeUrl("HTTPS://Example.com:443/a?utm_source=x&q=hi#top"));`,
    },
    tests: [
      {
        name: "Clean and normalize",
        expression:
          "normalizeUrl('HTTPS://Example.com:443/a/../B?utm_source=x&x=2#top')",
        expected: "https://example.com/B?x=2",
      },
      {
        name: "Keep duplicate key order",
        expression:
          "normalizeUrl('http://ExAmPlE.com:80/A/?z=1&UtM_q=2&a=3&z=4')",
        expected: "http://example.com/A/?z=1&a=3&z=4",
      },
      {
        name: "Reject relative and invalid inputs",
        expression: "[normalizeUrl('/x'), normalizeUrl('not a url')]",
        expected: [null, null],
      },
      {
        name: "Reject other protocols and credentials",
        expression:
          "[normalizeUrl('ftp://example.com/file'),normalizeUrl('https://u:p@example.com/'),normalizeUrl('https://u@example.com/')]",
        expected: [null, null, null],
      },
      {
        name: "Keep nondefault port and encode space",
        expression: "normalizeUrl('https://example.com:8443/x?q=a%20b#part')",
        expected: "https://example.com:8443/x?q=a+b",
      },
      {
        name: "All query parameters removed",
        expression: "normalizeUrl('https://example.com?utm_one=1&UTM_TWO=2')",
        expected: "https://example.com/",
      },
    ],
  },
  {
    id: "retry-backoff",
    title: "Retry with exponential backoff",
    category: "Async programming",
    difficulty: "Medium",
    description:
      "Write retry(operation, maxAttempts, initialDelayMs, sleep). Call operation immediately. After a failure with attempts remaining, await sleep with initialDelayMs, then double the delay after each further failure. Return the first successful value or throw the final operation error.",
    constraints:
      "maxAttempts includes the first call. Require a positive integer and a finite nonnegative initialDelayMs, otherwise reject with RangeError before doing any work. Use the injected sleep function so tests need no real waits. Do not sleep after the final failure.",
    examples: [
      {
        input:
          "fail, fail, succeed with maxAttempts = 3 and initialDelayMs = 10",
        output: "Three calls, delays [10, 20], then the successful value",
      },
      { input: "succeed on first call", output: "One call, no delays" },
    ],
    hint: "Track the attempt number. Before sleeping, distinguish an ordinary failed attempt from the last allowed attempt.",
    starter: {
      ts: `async function retry<T>(
  operation: () => Promise<T>,
  maxAttempts: number,
  initialDelayMs: number,
  sleep: (ms: number) => Promise<void>
): Promise<T> {
  // TODO: Validate options, then retry with the injected delay.
  return operation();
}

void retry(async () => "ready", 3, 10, async () => {}).then(value => console.log(value));`,
      js: `async function retry(operation, maxAttempts, initialDelayMs, sleep) {
    // TODO: Validate options, then retry with the injected delay.
    return operation();
}
void retry(async () => "ready", 3, 10, async () => { }).then(value => console.log(value));`,
    },
    solution: {
      ts: `async function retry<T>(
  operation: () => Promise<T>,
  maxAttempts: number,
  initialDelayMs: number,
  sleep: (ms: number) => Promise<void>
): Promise<T> {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 ||
      !Number.isFinite(initialDelayMs) || initialDelayMs < 0) {
    throw new RangeError("Invalid retry options");
  }
  let delay = initialDelayMs;
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt === maxAttempts) throw error;
    }
    await sleep(delay);
    delay *= 2;
  }
}

void retry(async () => "ready", 3, 10, async () => {}).then(value => console.log(value));`,
      js: `async function retry(operation, maxAttempts, initialDelayMs, sleep) {
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 ||
        !Number.isFinite(initialDelayMs) || initialDelayMs < 0) {
        throw new RangeError("Invalid retry options");
    }
    let delay = initialDelayMs;
    for (let attempt = 1;; attempt++) {
        try {
            return await operation();
        }
        catch (error) {
            if (attempt === maxAttempts)
                throw error;
        }
        await sleep(delay);
        delay *= 2;
    }
}
void retry(async () => "ready", 3, 10, async () => { }).then(value => console.log(value));`,
    },
    tests: [
      {
        name: "Immediate success",
        expression:
          "(async () => { let calls = 0; const waits = []; const value = await retry(async () => { calls++; return 42; },3,10,async ms => { waits.push(ms); }); return [value,calls,waits]; })()",
        expected: [42, 1, []],
      },
      {
        name: "Exponential schedule",
        expression:
          "(async () => { let calls = 0; const waits = []; const value = await retry(async () => { if (++calls < 4) throw Error('temporary'); return 'ok'; },4,5,async ms => { waits.push(ms); }); return [value,calls,waits]; })()",
        expected: ["ok", 4, [5, 10, 20]],
      },
      {
        name: "Final error and total wait count",
        expression:
          "(async () => { let calls = 0; const waits = []; const finalError = Error('last'); try { await retry(async () => { if (++calls === 3) throw finalError; throw Error('first'); },3,2,async ms => { waits.push(ms); }); } catch (e) { return [e === finalError,calls,waits]; } return null; })()",
        expected: [true, 3, [2, 4]],
      },
      {
        name: "Zero-delay retry",
        expression:
          "(async () => { let calls = 0; const waits = []; const v = await retry(async () => { if (++calls === 1) throw Error(); return 0; },2,0,async ms => { waits.push(ms); }); return [v,waits]; })()",
        expected: [0, [0]],
      },
      {
        name: "Validate before running",
        expression:
          "(async () => { let calls = 0; const errors = []; for (const [n,d] of [[0,1],[1.5,1],[1,-1],[2,Infinity]]) { try { await retry(async () => ++calls,n,d,async () => {}); errors.push(false); } catch (e) { errors.push(e instanceof RangeError); } } return [calls,errors]; })()",
        expected: [0, [true, true, true, true]],
      },
      {
        name: "Wait before the next attempt",
        expression:
          "(async () => { let attempts = 0; let release; const gate = new Promise(r => { release = r; }); const work = retry(async () => { if (++attempts === 1) throw Error(); return 'ok'; },2,3,async () => gate); await new Promise(r => setTimeout(r,0)); const before = attempts; release(); await work; return [before,attempts]; })()",
        expected: [1, 2],
      },
    ],
  },
  {
    id: "promise-worker-pool",
    title: "Concurrent promise worker pool",
    category: "Async programming",
    difficulty: "Medium",
    description:
      "Write mapWithConcurrency(items, limit, worker). Process items with up to limit worker calls in flight, then return all results in input order. Supply each worker its item and original index. Use available slots when unscheduled work remains.",
    constraints:
      "Require a positive integer limit, including for an empty input. Reject with RangeError before running workers when invalid. A rejected worker rejects the returned promise with its error. Already-started work may finish. All test workers use local promises.",
    examples: [
      {
        input: "items [2, 3, 4], limit 2, worker doubles each item",
        output: "[4, 6, 8] in input order",
      },
      { input: "items [], limit 3", output: "[]" },
    ],
    hint: "Start a fixed number of loops. Each one claims a new index synchronously, then awaits its operation before claiming again.",
    starter: {
      ts: `async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  // TODO: Limit active calls and restore input order.
  return [];
}

void mapWithConcurrency([2, 3, 4], 2, async n => n * 2).then(values => console.log(values));`,
      js: `async function mapWithConcurrency(items, limit, worker) {
    // TODO: Limit active calls and restore input order.
    return [];
}
void mapWithConcurrency([2, 3, 4], 2, async (n) => n * 2).then(values => console.log(values));`,
    },
    solution: {
      ts: `async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError("Invalid concurrency");
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let failed = false;

  async function consume(): Promise<void> {
    while (!failed && nextIndex < items.length) {
      const index = nextIndex++;
      try {
        results[index] = await worker(items[index]!, index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }

  const count = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, consume));
  return results;
}

void mapWithConcurrency([2, 3, 4], 2, async n => n * 2).then(values => console.log(values));`,
      js: `async function mapWithConcurrency(items, limit, worker) {
    if (!Number.isInteger(limit) || limit < 1)
        throw new RangeError("Invalid concurrency");
    const results = new Array(items.length);
    let nextIndex = 0;
    let failed = false;
    async function consume() {
        while (!failed && nextIndex < items.length) {
            const index = nextIndex++;
            try {
                results[index] = await worker(items[index], index);
            }
            catch (error) {
                failed = true;
                throw error;
            }
        }
    }
    const count = Math.min(limit, items.length);
    await Promise.all(Array.from({ length: count }, consume));
    return results;
}
void mapWithConcurrency([2, 3, 4], 2, async (n) => n * 2).then(values => console.log(values));`,
    },
    tests: [
      {
        name: "Supply original index",
        expression: "mapWithConcurrency(['a','b','c'],2,async (v,i) => v+i)",
        expected: ["a0", "b1", "c2"],
      },
      {
        name: "Handle empty input",
        expression:
          "mapWithConcurrency([],4,async () => { throw Error('unexpected call'); })",
        expected: [],
      },
      {
        name: "Fill slots and enforce ceiling",
        expression:
          "(async () => { let release; const gate = new Promise(r => { release = r; }); let active = 0, peak = 0, calls = 0; const work = mapWithConcurrency([1,2,3,4,5],2,async x => { calls++; active++; peak = Math.max(peak,active); await gate; active--; return x; }); await new Promise(r => setTimeout(r,0)); const firstWave = calls; release(); const values = await work; return [firstWave,peak,values]; })()",
        expected: [2, 2, [1, 2, 3, 4, 5]],
      },
      {
        name: "Keep input order on reversed completion",
        expression:
          "(async () => { const releases = []; const gates = Array.from({length:3},(_,i) => new Promise(r => { releases[i] = r; })); const work = mapWithConcurrency([10,20,30],3,async (x,i) => { await gates[i]; return x; }); for (const i of [2,1,0]) { releases[i](); await Promise.resolve(); } return await work; })()",
        expected: [10, 20, 30],
      },
      {
        name: "Propagate worker error",
        expression:
          "(async () => { const failure = Error('failed'); try { await mapWithConcurrency([0,1],1,async n => { if (n === 1) throw failure; return n; }); } catch (e) { return e === failure; } return false; })()",
        expected: true,
      },
      {
        name: "Invalid limit with empty input",
        expression:
          "(async () => { const errors = []; for (const limit of [0,-1,1.5,Infinity]) { try { await mapWithConcurrency([],limit,async n => n); errors.push(false); } catch (e) { errors.push(e instanceof RangeError); } } return errors; })()",
        expected: [true, true, true, true],
      },
      {
        name: "Refill as soon as any slot frees",
        expression:
          "(async () => { let release; const gate = new Promise(r => { release = r; }); let seen = new Set(); const work = mapWithConcurrency([0,1,2],2,async n => { seen.add(n); if (n === 0) await gate; return n; }); await new Promise(r => setTimeout(r,0)); const scheduled = seen.has(2); release(); await work; return scheduled; })()",
        expected: true,
      },
    ],
  },
  ...applicationExercises,
];
