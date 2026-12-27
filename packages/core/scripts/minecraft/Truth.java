import java.lang.reflect.*;
import java.util.*;

/**
 * Asks the game itself which biome a seed has at many places, and where it may start its structures, so that our own
 * arithmetic can be compared with it. It never starts a server: it only calls the classes that decide it.
 *
 *   java -cp <server.jar and its libraries> Truth.java <points> <seed> <seed>…
 *
 * Mojang renames these methods every other version, so they are looked for by what they take and what they return.
 */
public class Truth {
  static final String NET = "net.minecraft.";
  static final String GEN = NET + "world.level.levelgen.";
  static final String BIOME = NET + "world.level.biome.";

  static Class<?> type(String name) throws ClassNotFoundException {
    return Class.forName(name);
  }

  static Object constant(String type, String field) throws Exception {
    Field f = type(type).getDeclaredField(field);
    f.setAccessible(true);
    return f.get(null);
  }

  /** The method of `owner` that returns `result` and whose arguments are exactly some of `given`. */
  static Object call(Class<?> owner, Object self, Class<?> result, Object... given) throws Exception {
    for (Class<?> c = owner; c != null; c = c.getSuperclass()) {
      for (Method m : c.getDeclaredMethods()) {
        if (m.isSynthetic() || Modifier.isStatic(m.getModifiers()) != (self == null) || !result.isAssignableFrom(m.getReturnType())) continue;
        Object[] args = match(m.getParameterTypes(), given);
        if (args == null) continue;
        m.setAccessible(true);
        return m.invoke(self, args);
      }
    }
    throw new NoSuchMethodException(owner.getName() + " -> " + result.getName());
  }

  static Object[] match(Class<?>[] wanted, Object[] given) {
    if (wanted.length != given.length) return null;
    List<Object> left = new ArrayList<>(Arrays.asList(given));
    Object[] args = new Object[wanted.length];
    for (int i = 0; i < wanted.length; i++) {
      Class<?> w = wanted[i] == long.class ? Long.class : wanted[i] == int.class ? Integer.class : wanted[i];
      int found = -1;
      for (int j = 0; j < left.size() && found < 0; j++) if (w.isInstance(left.get(j))) found = j;
      if (found < 0) return null;
      args[i] = left.remove(found);
    }
    return args;
  }

  static Object lookup(Object provider, String registry) throws Exception {
    Object key = constant(NET + "core.registries.Registries", registry);
    for (Method m : type(NET + "core.HolderLookup$Provider").getMethods()) {
      if (m.getName().equals("lookupOrThrow") && m.getParameterCount() == 1) return m.invoke(provider, key);
    }
    throw new NoSuchMethodException("lookupOrThrow");
  }

  static Object get(Object lookup, Object key) throws Exception {
    return type(NET + "core.HolderGetter").getMethod("getOrThrow", type(NET + "resources.ResourceKey")).invoke(lookup, key);
  }

  static Object value(Object holder) throws Exception {
    return type(NET + "core.Holder").getMethod("value").invoke(holder);
  }

  /** minecraft:plains, out of ResourceKey[minecraft:worldgen/biome / minecraft:plains]. */
  static String id(Object holder) throws Exception {
    Object key = ((Optional<?>) type(NET + "core.Holder").getMethod("unwrapKey").invoke(holder)).get();
    return key.toString().replaceAll("^.* / (?:minecraft:)?(.*)]$", "$1");
  }

  public static void main(String[] args) throws Exception {
    type(NET + "SharedConstants").getMethod("tryDetectVersion").invoke(null);
    type(NET + "server.Bootstrap").getMethod("bootStrap").invoke(null);
    java.io.PrintStream out = new java.io.PrintStream(new java.io.FileOutputStream(java.io.FileDescriptor.out));

    Class<?> providerType = type(NET + "core.HolderLookup$Provider");
    Object game = call(type(NET + "data.registries.VanillaRegistries"), null, providerType);
    Object settings = lookup(game, "NOISE_SETTINGS");
    Object noises = lookup(game, "NOISE");
    Object lists = lookup(game, "MULTI_NOISE_BIOME_SOURCE_PARAMETER_LIST");
    Class<?> sampler = type(BIOME + "Climate$Sampler");
    Class<?> target = type(BIOME + "Climate$TargetPoint");
    Class<?> holder = type(NET + "core.Holder");
    Class<?> multi = type(BIOME + "MultiNoiseBiomeSource");
    Class<?> ending = type(BIOME + "TheEndBiomeSource");
    int points = Integer.parseInt(args[0]);

    for (int s = 1; s < args.length; s++) {
      long seed = Long.parseLong(args[s]);
      Random random = new Random(seed);
      for (String dimension : new String[] {"OVERWORLD", "NETHER", "END"}) {
        Object noise = value(get(settings, constant(GEN + "NoiseGeneratorSettings", dimension)));
        Object state = call(type(GEN + "RandomState"), null, type(GEN + "RandomState"), noises, seed, noise);
        Object climate;
        try {
          climate = call(state.getClass(), state, sampler);
        } catch (NoSuchMethodException e) {
          climate = call(state.getClass(), state, sampler, constant(GEN + "densityfunction.SamplerContext", "EMPTY_UNCACHED"));
        }
        Object source = dimension.equals("END")
          ? call(ending, null, ending, lookup(game, "BIOME"))
          : call(multi, null, multi, get(lists, constant(BIOME + "MultiNoiseBiomeSourceParameterLists", dimension)));
        for (int i = 0; i < points; i++) {
          int spread = i % 2 == 0 ? 2_000 : 200_000;
          int x = random.nextInt(2 * spread) - spread;
          int z = random.nextInt(2 * spread) - spread;
          Object biome;
          if (dimension.equals("END")) {
            biome = call(ending, source, holder, x, 16, z, climate);
          } else {
            Object here = call(sampler, climate, target, x, 16, z);
            // Seen from above: at the surface depth is 0, whatever the height.
            List<Object> climateHere = new ArrayList<>();
            for (RecordComponent c : target.getRecordComponents()) climateHere.add(c.getName().equals("depth") ? 0L : c.getAccessor().invoke(here));
            Object above = target.getDeclaredConstructors()[0].newInstance(climateHere.toArray());
            biome = call(multi, source, holder, above);
          }
          out.println("biome " + seed + " " + dimension.toLowerCase() + " " + x * 4 + " " + z * 4 + " " + id(biome));
        }
      }

      Object sets = lookup(game, "STRUCTURE_SET");
      List<?> all = ((java.util.stream.Stream<?>) type(NET + "core.HolderLookup").getMethod("listElements").invoke(sets)).toList();
      for (Object set : all) {
        Object placement = type(GEN + "structure.StructureSet").getMethod("placement").invoke(value(set));
        Method spot;
        Method passes;
        try {
          spot = placement.getClass().getMethod("getPotentialStructureChunk", long.class, int.class, int.class);
          passes = type(GEN + "structure.placement.StructurePlacement").getMethod("applyAdditionalChunkRestrictions", int.class, int.class, long.class);
        } catch (NoSuchMethodException e) {
          // Strongholds follow rings, and are not checked.
          continue;
        }
        spot.setAccessible(true);
        for (int i = 0; i < 60; i++) {
          int x = random.nextInt(20_000) - 10_000;
          int z = random.nextInt(20_000) - 10_000;
          Object chunk = spot.invoke(placement, seed, x, z);
          int[] at = new int[2];
          for (int k = 0; k < 2; k++) at[k] = coordinate(chunk, k == 0 ? "x" : "z");
          out.println("structure " + seed + " " + id(set) + " " + x + " " + z + " " + at[0] + " " + at[1] + " " + passes.invoke(placement, at[0], at[1], seed));
        }
      }
    }
    out.flush();
    System.exit(0);
  }

  /** ChunkPos was a class with public fields, and then became a record. */
  static int coordinate(Object chunk, String name) throws Exception {
    try {
      return (int) chunk.getClass().getMethod(name).invoke(chunk);
    } catch (NoSuchMethodException e) {
      return (int) chunk.getClass().getField(name).get(chunk);
    }
  }
}
