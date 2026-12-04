package inc.aden.omniforge;
public final class OfflineMathTest {
    private static void expect(String input,String expected){
        String got=OfflineMath.solve(input);
        if(expected==null?got!=null:!expected.equals(got))
            throw new AssertionError(input+": expected ["+expected+"] but got ["+got+"]");
    }
    public static void main(String[] ignored){
        expect("Calculate 2+3*4","2+3*4 = 14");
        expect("calculate (12+8)*3^2","(12+8)*3^2 = 180");
        expect("What is -(2+3)^2?","-(2+3)^2 = -25");
        expect("calculate 2^3^2","2^3^2 = 512");
        expect("calculate 8/0",null);
        expect("tell me how to code",null);
        expect("calculate process.exit(0)",null);
        expect("calculate (2 + 4",null);
        expect("calculate 1 2 + 3",null);
        expect("calculate 1. 2 + 3",null);
        expect("calculate 1 / 100000000000","1 / 100000000000 = 1.00000000e-11");
        expect("calculate 0 - 0","0 - 0 = 0");
        expect("calculate 2 +\n3 * 4","2 +\n3 * 4 = 14");
        System.out.println("PASS: 13 deterministic arithmetic checks");
    }
}
