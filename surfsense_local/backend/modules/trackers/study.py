"""Study Sprint 9a02590. Dossier IDs follow index.html rendering order."""

TOPICS = {
    "Arrays, Strings & Hashing": [
        ("Two Sum", "Easy", True),
        ("Trapping Rain Water", "Hard", True),
        ("Subarray Sum Equals K", "Medium", True),
        ("Merge Intervals", "Medium", True),
        ("Container With Most Water", "Medium", False),
        ("Product of Array Except Self", "Medium", False),
        ("3Sum / 4Sum", "Medium", False),
        ("Group Anagrams", "Medium", False),
        ("First Missing Positive", "Hard", False),
    ],
    "Sliding Window": [
        ("Longest Substring Without Repeating Characters", "Medium", True),
        ("Minimum Window Substring", "Hard", True),
        ("Max Consecutive Ones III", "Medium", False),
        ("Longest Repeating Character Replacement", "Medium", False),
    ],
    "Binary Search": [
        ("Search in Rotated Sorted Array", "Medium", True),
        ("Koko Eating Bananas", "Medium", False),
        ("Find Peak Element", "Medium", False),
        ("Median of Two Sorted Arrays", "Hard", False),
    ],
    "Graphs — BFS / DFS / Topological Sort": [
        ("Number of Islands", "Medium", True),
        ("Course Schedule (I & II)", "Medium", True),
        ("Clone Graph", "Medium", True),
        ("Word Ladder", "Hard", True),
        ("Rotting Oranges", "Medium", True),
        ("Pacific Atlantic Water Flow", "Medium", False),
        ("Path With Maximum Minimum Value", "Medium", False),
    ],
    "Trees": [
        ("Lowest Common Ancestor of a Binary Tree", "Medium", True),
        ("Binary Tree Maximum Path Sum", "Hard", True),
        ("Binary Tree Level Order Traversal", "Medium", False),
        ("Serialize and Deserialize Binary Tree", "Hard", False),
        ("Validate BST", "Medium", False),
    ],
    "Heaps, Intervals & Top-K": [
        ("Meeting Rooms II", "Medium", True),
        ("Merge k Sorted Lists", "Hard", True),
        ("Meeting Rooms III", "Hard", False),
        ("Top K Frequent Elements", "Medium", False),
        ("Find Median from Data Stream", "Hard", False),
    ],
    "Dynamic Programming": [
        ("Word Break", "Medium", True),
        ("Coin Change", "Medium", True),
        ("Maximum Subarray", "Medium", True),
        ("Edit Distance", "Medium", True),
        ("Longest Increasing Subsequence", "Medium", False),
        ("Longest Palindromic Substring", "Medium", False),
    ],
    "Linked Lists & Design": [
        ("LRU Cache", "Medium", True),
        ("Reverse Linked List", "Easy", False),
        ("Linked List Cycle", "Easy", False),
        ("Reverse Nodes in k-Group", "Hard", False),
    ],
    "Strings & Stack-Based": [
        ("Text Justification", "Hard", True),
        ("Valid Anagram", "Easy", False),
        ("Basic Calculator", "Hard", False),
        ("Daily Temperatures", "Medium", False),
        ("Search Suggestions System", "Medium", False),
        ("Word Search II", "Hard", False),
    ],
}


def dossier(progress: dict) -> dict:
    topics = []
    index = 0
    for name, questions in TOPICS.items():
        items = []
        for title, difficulty, must_do in questions:
            items.append(
                {
                    "id": index,
                    "title": title,
                    "difficulty": difficulty,
                    "mustDo": must_do,
                    "completed": str(index) in progress,
                }
            )
            index += 1
        topics.append(
            {
                "name": name,
                "completed": sum(item["completed"] for item in items),
                "items": items,
            }
        )
    # Do not silently misreport unknown or noncanonical source IDs.
    if sum(topic["completed"] for topic in topics) != len(progress):
        raise ValueError
    return {"completed": len(progress), "total": index, "topics": topics}
