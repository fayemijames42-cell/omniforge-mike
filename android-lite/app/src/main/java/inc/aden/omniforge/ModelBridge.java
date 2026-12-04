package inc.aden.omniforge;

import java.nio.charset.StandardCharsets;

public final class ModelBridge {
    private static final boolean LIBRARY_PRESENT;
    static {
        boolean available;
        try { System.loadLibrary("michelle"); available=true; }
        catch (UnsatisfiedLinkError | SecurityException error) { available=false; }
        LIBRARY_PRESENT=available;
    }
    private ModelBridge(){}
    public static boolean supported(){return LIBRARY_PRESENT;}
    public static boolean nativeLoad(String path){
        return nativeLoadUtf8(path.getBytes(StandardCharsets.UTF_8));
    }
    public static String nativeReply(String prompt,int maxTokens){
        byte[] reply=nativeReplyUtf8(prompt.getBytes(StandardCharsets.UTF_8),maxTokens);
        return reply==null?null:new String(reply,StandardCharsets.UTF_8);
    }
    private static native boolean nativeLoadUtf8(byte[] path);
    private static native byte[] nativeReplyUtf8(byte[] prompt,int maxTokens);
    static native void nativePrepareReply();
    public static native void nativeStop();
    public static native void nativeRelease();
}
