package inc.aden.omniforge;

import java.util.List;
import java.util.Objects;

public final class ResearchTopicsTest {
    private static void expect(Object actual,Object expected){
        if(!Objects.equals(actual,expected))throw new AssertionError("Expected "+expected+", got "+actual);
    }

    public static void main(String[] args){
        expect(ResearchTopics.targets(List.of("Can we talk about solar energy? My email is test@example.com",
                "Solar energy and NASA", "Ohm's law", "YABATECH"),3),
                List.of("Solar energy",ResearchTopics.SPACE_NEWS,"Ohm's law"));
        expect(ResearchTopics.lookup("What is solar energy?",""),"Solar energy");
        expect(ResearchTopics.lookup("Tell me more.","We talked about solar energy"),"Solar energy");
        expect(ResearchTopics.lookup("What is it?","Solar energy or Boolean algebra?"),null);
        expect(ResearchTopics.lookup("What is my Boolean algebra homework?",""),null);
        expect(ResearchTopics.lookup("What is the latest admission result at YABATECH?",""),null);
        expect(ResearchTopics.lookup("What's new with NASA?",""),ResearchTopics.SPACE_NEWS);
        expect(ResearchTopics.lookup("Any news?","We discussed NASA"),ResearchTopics.SPACE_NEWS);
        expect(ResearchTopics.timely("Write an update for my blog"),false);
        expect(ResearchTopics.due(100,100+ResearchTopics.DAY-1),false);
        expect(ResearchTopics.due(100,100+ResearchTopics.DAY),true);
        String stale=ResearchTopics.describe("Solar energy","An extract.",100,100+ResearchTopics.DAY);
        if(!stale.contains("older saved copy")||!stale.contains("https://en.wikipedia.org/wiki/Solar_energy"))
            throw new AssertionError(stale);
        System.out.println("PASS: 12 research selection, relevance, privacy and freshness checks");
    }
}
