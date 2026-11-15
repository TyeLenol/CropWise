"""Optional real Khaya smoke test. Uses 2 API calls if both cache entries miss.
Never prints the subscription key or secret headers.
"""
from pathlib import Path
import sys,asyncio
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend import config,khaya

async def main():
    if not config.khaya_key():
        print('Khaya key missing. Set CROPWISE_KHAYA_SUBSCRIPTION_KEY in your private .env first.');return 1
    print('Testing a short English-to-Twi translation and Twi speech (up to 2 calls)...')
    try:
        result=await khaya.translate('Welcome to CropWise.','tw')
        print('Translation:',result['translation'])
        audio,cached=await khaya.synthesize(result['translation'],'tw','female')
        print('Speech:',len(audio),'bytes of MP3;', 'cached' if cached else 'fresh Khaya response')
        print('SUCCESS: Khaya translation and TTS responded. Listen in CropWise to assess voice quality.')
        return 0
    except (khaya.KhayaUnavailable,ValueError) as exc:
        print('Khaya could not complete the test:',exc)
        return 1

if __name__=='__main__':raise SystemExit(asyncio.run(main()))
