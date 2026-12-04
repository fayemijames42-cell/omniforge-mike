package inc.aden.omniforge;

import java.util.Locale;

/** Runs the same native bridge used by Android Lite against real local weights. */
public final class ModelBridgeSmokeTest {
    private static void check(boolean condition,String message){
        if(!condition)throw new AssertionError(message);
    }
    private static String reply(String question){
        String prompt="<|im_start|>system\nYou are MICHELLE. Answer briefly.<|im_end|>\n"
                +"<|im_start|>user\n"+question+"<|im_end|>\n<|im_start|>assistant\n";
        return ModelBridge.nativeReply(prompt,64);
    }
    public static void main(String[] args){
        check(args.length==1,"Provide the path to a local Qwen2.5 Instruct GGUF.");
        check(ModelBridge.supported(),"Could not load the native inference library.");
        try{
            check(ModelBridge.nativeLoad(args[0]),"Could not load the model.");
            ModelBridge.nativePrepareReply();
            String oxygen=reply("Reply with the single English word oxygen.");
            check(oxygen!=null&&oxygen.toLowerCase(Locale.ROOT).contains("oxygen"),"Expected the word oxygen, received: "+oxygen);
            ModelBridge.nativePrepareReply();
            ModelBridge.nativeStop();
            check(reply("Hello.")==null,"A stopped request returned a reply.");
            ModelBridge.nativePrepareReply();
            String chinese=reply("Translate Good morning into Chinese. Reply with only the Chinese translation. ☀️");
            check(chinese!=null&&chinese.codePoints().anyMatch(cp->Character.UnicodeScript.of(cp)==Character.UnicodeScript.HAN)
                    &&chinese.indexOf('\uFFFD')<0,"Expected a valid Chinese reply after cancellation, received: "+chinese);
            System.out.println("PASS: real JNI model load, offline chat, cancellation and Unicode output.");
        }finally{
            ModelBridge.nativeRelease();
        }
    }
}
