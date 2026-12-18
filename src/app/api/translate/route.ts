import { NextResponse } from "next/server";
import { translateCommentText } from "@/lib/translator";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: string;
      sourceLang?: string;
      targetLang?: string;
      simulateFailure?: boolean;
    };

    if (!body.text || !body.targetLang) {
      return NextResponse.json(
        { error: "Text and targetLang are required." },
        { status: 400 }
      );
    }

    const res = await translateCommentText({
      text: body.text,
      sourceLang: body.sourceLang,
      targetLang: body.targetLang,
      simulateFailure: body.simulateFailure,
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          error: res.error,
          detectedSourceLang: res.detectedSourceLang,
          retryable: true,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(res);
  } catch {
    return NextResponse.json(
      { error: "Translation failed unexpectedly.", retryable: true },
      { status: 500 }
    );
  }
}
