
import { GoogleGenAI, Type } from "@google/genai";
import { Point } from "../types";

const getAiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key is missing");
  }
  return new GoogleGenAI({ apiKey });
};

// --- Document Corner Detection ---

export const detectDocumentCorners = async (base64Image: string): Promise<Point[] | null> => {
  try {
    const ai = getAiClient();
    const base64Data = base64Image.replace(/^data:image\/\w+;base64,/, "");

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
           {
            inlineData: {
              data: base64Data,
              mimeType: 'image/jpeg', 
            },
          },
          {
            text: `Detect the 4 corners of the paper/document in this image. 
            Return them in a specific order: Top-Left, Top-Right, Bottom-Right, Bottom-Left.
            Return the coordinates normalized (0 to 1000) based on the image dimensions.`
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            corners: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  x: { type: Type.INTEGER, description: "X coordinate (0-1000)" },
                  y: { type: Type.INTEGER, description: "Y coordinate (0-1000)" }
                },
                required: ["x", "y"]
              }
            }
          }
        }
      }
    });

    const jsonText = response.text;
    if (!jsonText) return null;
    
    const data = JSON.parse(jsonText);
    if (data.corners && data.corners.length === 4) {
       return data.corners.map((c: any) => ({ x: c.x / 1000, y: c.y / 1000 }));
    }
    return null;
  } catch (error) {
    console.error("Failed to detect corners:", error);
    // Return null to trigger fallback (manual default corners)
    return null;
  }
};


// --- OCR Extraction ---

export const extractTextFromImage = async (base64Image: string): Promise<string> => {
  try {
    const ai = getAiClient();
    
    const base64Data = base64Image.replace(/^data:image\/\w+;base64,/, "");

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: 'image/jpeg',
            },
          },
          {
            text: `You are an intelligent OCR engine. Extract the text from this document image.
            
            CRITICAL RULES FOR "SMART" EXTRACTION:
            1. **Ignore Boilerplate/Template Text**: Do NOT transcribe pre-printed fields like "Page:", "Date:", "Subject:", or header/footer lines UNLESS they have user-written content filled in next to them.
            2. **Content Focus**: Extract the actual content (handwritten or printed body text).
            3. **Smart Annotation Handling**: If the document contains words in a secondary language (e.g., Arabic words on an English page) that act as translations, clarifications, or labels for specific terms (often located nearby or connected by arrows), do NOT list them separately or disjointedly. Instead, insert the secondary language text in parentheses \`()\` immediately after the term or phrase it clarifies in the main text flow.
            4. **Formatting**: Preserve paragraphs and lists.
            5. **Layout**: If it's a table, format as Markdown table.
            6. **No Filler**: Do not output conversational text. Just the extracted content.
            `
          },
        ],
      },
    });

    return response.text || "";
  } catch (error) {
    console.error("Gemini OCR Error:", error);
    throw new Error("Failed to extract text using AI.");
  }
};
