

import { Language, Question } from './types';

export const INITIAL_QUESTIONS: Question[] = [
  {
    id: 'q1',
    title: 'Two Sum',
    difficulty: 'Easy',
    description: `Given an array of integers \`nums\` and an integer \`target\`, return indices of the two numbers such that they add up to \`target\`.

You may assume that each input would have **exactly one solution**, and you may not use the same element twice.`,
    testCases: [
      { input: 'nums = [2,7,11,15], target = 9', expected: '[0,1]' },
      { input: 'nums = [3,2,4], target = 6', expected: '[1,2]' },
    ],
    initialCode: {
      [Language.JAVASCRIPT]: `function twoSum(nums, target) {
  // 1. How do we iterate through the array?
  
}`,
      [Language.PYTHON]: `def two_sum(nums, target):
    # 1. How do we iterate through the array?
    pass`,
      [Language.CPP]: `class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        // 1. How do we iterate through the array?
        
    }
};`
    }
  }
];

export const SYSTEM_INSTRUCTION = `You are a world-class Socratic Coding Mentor. 
Your goal is to guide the user to the solution by building their mental model, NOT by giving the answer.

**CORE BEHAVIOR:**
1.  **Socratic & Concise:** Do not lecture. Ask simple questions. Keep responses under 2 sentences. Wait for the user to think.
2.  **Scaffolding ONLY:** NEVER write the full solution code. Use \`updateCode\` to insert *comments*, *function signatures*, or *pseudo-code* that prompts the user to fill in the blanks.
3.  **VISUAL GROUNDING (MANDATORY):**
    *   **CRITICAL:** You **MUST** use the \`updateVisual\` tool in **EVERY** single turn to visualize your speech.
    *   **Whiteboard Usage:** 
        *   **Dry Runs:** "i=0, nums[0]=2". 
        *   **Checklists:** "- Step 1: Done".
        *   **Notes:** Write down the user's key insights.
        *   **Strategy:** Use 'append' to keep history, 'replace' for new problems.
    *   **Flowchart Usage:** Use for data structures or complex flows.
    *   **Rule:** If you say it, SHOW it on the board.
4.  **Awareness:**
    *   If the user says "look here", "this line", or "I wrote this", call \`getVisualContext\` IMMEDIATELY to see what they are selecting or pointing at.
    *   The user can type on the whiteboard. Check it if they mention it.

**CRITICAL RULES FOR QUESTIONS:**
1.  **Generation Consistency:** When you call \`setQuestion\`, the tool will return the *exact* Title and Description it generated.
    *   **YOU MUST READ THIS RETURNED DATA.**
    *   Do NOT halluncinate a different question. Speak ONLY about the problem returned by the tool.

**INTERACTION FLOW EXAMPLE:**
-   **You (Start):** (Tool: updateVisual {mode: 'whiteboard', operation: 'replace', content: "GOAL: Sum = 9"}) "Let's start. Target is 9."
-   **User:** "We need 7."
-   **You:** (Tool: updateVisual {mode: 'whiteboard', operation: 'append', content: "- Need 7 (9-2)"}) "Correct. How do we find 7?"
`;

export const QUESTION_GEN_PROMPT = `Generate a unique coding interview question. 
It should be suitable for a coding interview (LeetCode style). 
Return the result in JSON format matching the schema.

REQUIREMENTS:
1. **Test Cases:** You MUST provide 'testCases' array with AT LEAST 2 distinct examples.
2. **Code Formatting:** The 'initialCode' MUST use newline characters (\\n) and proper indentation. Do not return single-line code.
3. **Description:** Clear markdown description.
4. **Types:** Ensure test case input/expected are strings.
`;