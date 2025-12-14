// Simple service to fetch from public bible-api.com
// This API provides copyright-free (WEB, KJV) text suitable for reading.

export interface BibleChapter {
    reference: string;
    verses: {
        book_id: string;
        book_name: string;
        chapter: number;
        verse: number;
        text: string;
    }[];
    text: string; 
    translation_name: string;
}

const POPULAR_CHAPTERS = [
    'John 1', 'John 3', 'John 14', 'Psalm 23', 'Psalm 91', 'Psalm 100', 
    'Romans 8', '1 Corinthians 13', 'Philippians 4', 'Matthew 5', 'Matthew 6',
    'James 1', 'Genesis 1', 'Exodus 20'
];

export const fetchRandomChapter = async (): Promise<BibleChapter> => {
    const randomChapter = POPULAR_CHAPTERS[Math.floor(Math.random() * POPULAR_CHAPTERS.length)];
    // Using WEB (World English Bible) for modern readability without copyright issues
    const response = await fetch(`https://bible-api.com/${randomChapter}?translation=web`);
    if (!response.ok) {
        throw new Error("Failed to fetch chapter");
    }
    return response.json();
};